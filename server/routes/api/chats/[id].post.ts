import type { UIMessage } from 'ai'
import { convertToModelMessages, createUIMessageStream, createUIMessageStreamResponse, generateText, isStepCount, smoothStream, streamText, toUIMessageStream } from 'ai'
import { z } from 'zod'
import type { AnthropicLanguageModelOptions } from '@ai-sdk/anthropic'
import { anthropic } from '@ai-sdk/anthropic'
import type { GoogleLanguageModelOptions } from '@ai-sdk/google'
import { google } from '@ai-sdk/google'
import type { OpenAILanguageModelResponsesOptions } from '@ai-sdk/openai'
import { openai } from '@ai-sdk/openai'
import { checkBotId } from 'botid/server'
import { useUserSession } from '../../../utils/session'
import { useDrizzle, tables, eq, and } from '../../../utils/drizzle'
import { userMessageSchema } from '../../../utils/messages'
import { defineHandler, HTTPError } from 'nitro'
import { getValidatedRouterParams, readValidatedBody } from 'nitro/h3'
import { weatherTool } from '../../../utils/tools/weather'
import { chartTool } from '../../../utils/tools/chart'
import { MODELS } from '../../../../shared/utils/models'

export default defineHandler(async (event) => {
  // BotID only runs on Vercel, it needs the deployment's OIDC token
  const { isBot } = process.env.VERCEL ? await checkBotId() : { isBot: false }
  if (isBot) {
    throw new HTTPError({ statusCode: 403, statusMessage: 'Forbidden' })
  }

  const session = await useUserSession(event)

  const { id } = await getValidatedRouterParams(event, z.object({
    id: z.string()
  }).parse)

  const { model, messages, webSearch, reasoning } = await readValidatedBody(event, z.object({
    model: z.string().refine(value => MODELS.some(m => m.value === value), {
      message: 'Invalid model'
    }),
    messages: z.array(z.custom<UIMessage>()),
    webSearch: z.boolean().default(true),
    reasoning: z.boolean().default(true)
  }).parse)

  const db = useDrizzle()

  const chat = await db.query.chats.findFirst({
    where: (chat, { eq }) => and(eq(chat.id, id as string), eq(chat.userId, session.data.user?.id || session.id!)),
    with: {
      messages: true
    }
  })
  if (!chat) {
    throw new HTTPError({ statusCode: 404, statusMessage: 'Chat not found' })
  }

  if (!chat.title) {
    const { text: title } = await generateText({
      model: 'google/gemini-3.5-flash-lite',
      instructions: `You are a title generator for a chat:
          - Generate a short title based on the first user's message
          - The title should be less than 30 characters long
          - The title should be a summary of the user's message
          - Do not use quotes (' or ") or colons (:) or any other punctuation
          - Do not use markdown, just plain text`,
      prompt: JSON.stringify(messages[0])
    })

    await db.update(tables.chats).set({ title }).where(eq(tables.chats.id, id as string))
  }

  const lastMessage = messages[messages.length - 1]
  if (lastMessage?.role === 'user' && messages.length > 1) {
    const { id: messageId, parts } = await userMessageSchema.parseAsync(lastMessage).catch(() => {
      throw new HTTPError({ statusCode: 400, statusMessage: 'Invalid message' })
    })

    const [saved] = await db.insert(tables.messages).values({
      id: messageId,
      chatId: id as string,
      role: 'user',
      parts
    }).onConflictDoUpdate({
      target: tables.messages.id,
      set: { parts },
      // Only edit a message of this chat
      setWhere: eq(tables.messages.chatId, id as string)
    }).returning({ id: tables.messages.id })

    if (!saved) {
      throw new HTTPError({ statusCode: 409, statusMessage: 'Message belongs to another chat' })
    }
  }

  // Web search is a provider-defined tool, each provider has its own
  const webSearchTool = webSearch
    ? model.startsWith('anthropic/')
      ? anthropic.tools.webSearch_20250305()
      : model.startsWith('openai/')
        ? openai.tools.webSearch()
        : model.startsWith('google/')
          ? google.tools.googleSearch({})
          : undefined
    : undefined

  const webSearchInstructions = webSearchTool
    ? `**WEB SEARCH:**
- You have access to a web search tool to find current, up-to-date information
- Only use it when the user explicitly asks about recent events, real-time data, or current facts
- Do NOT search proactively — rely on your knowledge first
- Cite your sources when providing information from web search results

`
    : ''

  const abortController = new AbortController()
  event.runtime?.node?.req?.on('close', () => abortController.abort())

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const result = streamText({
        abortSignal: abortController.signal,
        model,
        instructions: `You are a knowledgeable and helpful AI assistant. ${session.data.user?.username ? `The user's name is ${session.data.user.username}.` : ''} Your goal is to provide clear, accurate, and well-structured responses.

**FORMATTING RULES (CRITICAL):**
- ABSOLUTELY NO MARKDOWN HEADINGS: Never use #, ##, ###, ####, #####, or ######
- NO underline-style headings with === or ---
- Use **bold text** for emphasis and section labels instead
- Examples:
  * Instead of "## Usage", write "**Usage:**" or just "Here's how to use it:"
  * Instead of "# Complete Guide", write "**Complete Guide**" or start directly with content
- Start all responses with content, never with a heading

${webSearchInstructions}**RESPONSE QUALITY:**
- Be concise yet comprehensive
- Use examples when helpful
- Break down complex topics into digestible parts
- Maintain a friendly, professional tone`,
        messages: await convertToModelMessages(messages),
        tools: {
          chart: chartTool,
          weather: weatherTool,
          ...(webSearchTool && { web_search: webSearchTool })
        },
        providerOptions: {
          anthropic: {
            thinking: reasoning
              ? { type: 'adaptive', display: 'summarized' }
              : { type: 'disabled' }
          } satisfies AnthropicLanguageModelOptions,
          google: {
            // Gemini 3 always thinks, the toggle only controls whether the thoughts are shown
            thinkingConfig: {
              includeThoughts: reasoning,
              thinkingLevel: 'low'
            }
          } satisfies GoogleLanguageModelOptions,
          openai: {
            reasoningEffort: reasoning ? 'low' : 'none',
            ...(reasoning && { reasoningSummary: 'detailed' })
          } satisfies OpenAILanguageModelResponsesOptions
        },
        stopWhen: isStepCount(5),
        experimental_transform: smoothStream()
      })

      if (!chat.title) {
        writer.write({
          type: 'data-chat-title',
          data: { message: 'Generating title...' },
          transient: true
        })
      }

      writer.merge(toUIMessageStream({
        stream: result.stream,
        sendSources: true,
        sendReasoning: reasoning
      }))
    },
    onEnd: async ({ messages }) => {
      await db.insert(tables.messages).values(messages.map(message => ({
        id: message.id,
        chatId: chat.id,
        role: message.role as 'user' | 'assistant',
        parts: message.parts
      }))).onConflictDoNothing()
    }
  })

  return createUIMessageStreamResponse({
    stream
  })
})
