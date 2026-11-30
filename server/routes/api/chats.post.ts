import { defineHandler, HTTPError } from 'nitro'
import { readValidatedBody } from 'nitro/h3'
import { z } from 'zod'
import { checkBotId } from 'botid/server'
import { useUserSession } from '../../utils/session'
import { useDrizzle, tables } from '../../utils/drizzle'

export default defineHandler(async (event) => {
  // BotID only runs on Vercel, it needs the deployment's OIDC token
  const { isBot } = process.env.VERCEL ? await checkBotId() : { isBot: false }
  if (isBot) {
    throw new HTTPError({ statusCode: 403, statusMessage: 'Forbidden' })
  }

  const session = await useUserSession(event)

  const { input } = await readValidatedBody(event, z.object({
    input: z.string()
  }).parse)
  const db = useDrizzle()

  const [chat] = await db.insert(tables.chats).values({
    title: '',
    userId: session.data.user?.id || session.id!
  }).returning()
  if (!chat) {
    throw new HTTPError({ statusCode: 500, statusMessage: 'Failed to create chat' })
  }

  await db.insert(tables.messages).values({
    chatId: chat.id,
    role: 'user',
    parts: [{ type: 'text', text: input }]
  })

  return chat
})
