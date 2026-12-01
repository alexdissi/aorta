import chatgpt from "#/assets/sources/chatgpt.webp";
import claude from "#/assets/sources/claude.webp";
import gemini from "#/assets/sources/gemini.webp";
import perplexity from "#/assets/sources/perplexity.webp";
import { m } from "#/paraglide/messages.js";

export type AiClientKey = "claude" | "chatgpt";

export const AI_CLIENTS: Record<
	AiClientKey,
	{
		name: string;
		vendor: string;
		logo: string;
		match: RegExp;
		open: string;
		ask: (q: string) => string;
		steps: () => string[];
	}
> = {
	claude: {
		name: "Claude",
		vendor: "Anthropic",
		logo: claude,
		match: /claude|anthropic/i,
		open: "https://claude.ai/new",
		ask: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}`,
		steps: () => [m.ai_claude_step1(), m.ai_claude_step2(), m.ai_claude_step3()],
	},
	chatgpt: {
		name: "ChatGPT",
		vendor: "OpenAI",
		logo: chatgpt,
		match: /chatgpt|openai/i,
		open: "https://chatgpt.com/",
		ask: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}`,
		steps: () => [m.ai_chatgpt_step1(), m.ai_chatgpt_step2(), m.ai_chatgpt_step3()],
	},
};

export const claudeAddUrl = (serverUrl: string) =>
	`https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Aorta&connectorUrl=${encodeURIComponent(serverUrl)}`;

export const CHATGPT_CONNECTORS_URL = "https://chatgpt.com/plugins";

export const suggestedQuestions = () => [m.ai_question1(), m.ai_question2(), m.ai_question3()];

export const SOON_CLIENTS = [
	{ key: "gemini", name: "Gemini", vendor: "Google", logo: gemini },
	{ key: "perplexity", name: "Perplexity", vendor: "Perplexity", logo: perplexity },
];
