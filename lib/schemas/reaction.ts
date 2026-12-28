import { z } from "zod";

/** The emojis people can react with, in the order the picker shows them. */
export const REACTION_EMOJIS = [
  "👍",
  "👎",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🎉",
  "🔥",
  "👀",
  "🙏",
  "✅",
  "❌",
  "🚀",
  "💯",
  "👏",
  "🤔",
  "😍",
  "😎",
  "🙌",
  "💡",
  "⚡",
  "🐛",
  "✨",
  "🤝",
] as const;

export const reactionEmojiSchema = z.enum(REACTION_EMOJIS, {
  error: "Choose one of the available emojis.",
});

export type ReactionEmoji = z.infer<typeof reactionEmojiSchema>;

/** What screen readers call each emoji. */
export const REACTION_NAMES: Record<ReactionEmoji, string> = {
  "👍": "Thumbs up",
  "👎": "Thumbs down",
  "❤️": "Heart",
  "😂": "Tears of joy",
  "😮": "Surprised",
  "😢": "Crying",
  "🎉": "Party popper",
  "🔥": "Fire",
  "👀": "Eyes",
  "🙏": "Folded hands",
  "✅": "Check mark",
  "❌": "Cross mark",
  "🚀": "Rocket",
  "💯": "Hundred points",
  "👏": "Clapping hands",
  "🤔": "Thinking",
  "😍": "Heart eyes",
  "😎": "Sunglasses",
  "🙌": "Raised hands",
  "💡": "Light bulb",
  "⚡": "Lightning",
  "🐛": "Bug",
  "✨": "Sparkles",
  "🤝": "Handshake",
};

export const toggleReactionSchema = z.object({
  messageId: z.string().min(1),
  emoji: reactionEmojiSchema,
});
