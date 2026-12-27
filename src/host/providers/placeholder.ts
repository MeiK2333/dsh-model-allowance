/**
 * Placeholder adapters for platforms without balance API support.
 *
 * These adapters declare the routes they serve and return `unsupported` status,
 * indicating that no balance or quota reading is available for these providers
 * while keeping their models switchable from the card.
 */

import type { LocalizedText } from '../../shared/types.ts'
import { defineAdapter, KIND_AMOUNT, type ProviderAdapter } from './shared.ts'

interface PlaceholderSpec {
  id: string
  routes: readonly string[]
  name: LocalizedText
  color: string
  icon?: string
  consoleUrl: string
}

function placeholderAdapter({
  id,
  routes,
  name,
  color,
  icon,
  consoleUrl,
}: PlaceholderSpec): ProviderAdapter {
  return defineAdapter({
    id,
    routes,
    kind: KIND_AMOUNT,
    readWithEnv: async ({ route }) => ({
      provider: route,
      status: 'unsupported',
      kind: KIND_AMOUNT,
    }),
    consoleUrl,
    display: {
      name: { zh: name.zh, en: name.en },
      mark: { ...(typeof icon === 'string' ? { icon } : {}), color },
    },
    fixtures: [
      {
        name: 'placeholder returns unsupported',
        services: {},
        expect: { status: 'unsupported', kind: KIND_AMOUNT },
      },
    ],
  })
}

const PLACEHOLDER_SPECS: readonly PlaceholderSpec[] = [
  {
    id: 'amazon-bedrock',
    routes: ['amazon-bedrock'],
    name: { zh: 'AWS Bedrock', en: 'AWS Bedrock' },
    color: '#ff9900',
    icon: 'aws',
    consoleUrl: 'https://console.aws.amazon.com/bedrock/',
  },
  {
    id: 'ant-ling',
    routes: ['ant-ling'],
    name: { zh: '蚂蚁灵光', en: 'Ant Ling' },
    color: '#1677ff',
    icon: 'ant',
    consoleUrl: 'https://www.ant-ling.com/',
  },
  {
    id: 'anthropic',
    routes: ['anthropic'],
    name: { zh: 'Anthropic (Claude)', en: 'Anthropic (Claude)' },
    color: '#d4a574',
    icon: 'anthropic',
    consoleUrl: 'https://console.anthropic.com/',
  },
  {
    id: 'azure',
    routes: ['azure'],
    name: { zh: 'Azure OpenAI', en: 'Azure OpenAI' },
    color: '#0078d4',
    icon: 'azure',
    consoleUrl: 'https://portal.azure.com/',
  },
  {
    id: 'baseten',
    routes: ['baseten'],
    name: { zh: 'Baseten', en: 'Baseten' },
    color: '#6366f1',
    icon: 'baseten',
    consoleUrl: 'https://app.baseten.co/',
  },
  {
    id: 'cerebras',
    routes: ['cerebras'],
    name: { zh: 'Cerebras', en: 'Cerebras' },
    color: '#f97316',
    icon: 'cerebras',
    consoleUrl: 'https://cloud.cerebras.ai/',
  },
  {
    id: 'cloudflare-ai-gateway',
    routes: ['cloudflare-ai-gateway'],
    name: { zh: 'Cloudflare AI Gateway', en: 'Cloudflare AI Gateway' },
    color: '#f38020',
    icon: 'cloudflare',
    consoleUrl: 'https://dash.cloudflare.com/',
  },
  {
    id: 'cloudflare-workers-ai',
    routes: ['cloudflare-workers-ai'],
    name: { zh: 'Cloudflare Workers AI', en: 'Cloudflare Workers AI' },
    color: '#f38020',
    icon: 'cloudflare',
    consoleUrl: 'https://dash.cloudflare.com/',
  },
  {
    id: 'fireworks',
    routes: ['fireworks'],
    name: { zh: 'Fireworks AI', en: 'Fireworks AI' },
    color: '#f43f5e',
    icon: 'fireworks',
    consoleUrl: 'https://app.fireworks.ai/',
  },
  {
    id: 'github-copilot',
    routes: ['github-copilot'],
    name: { zh: 'GitHub Copilot', en: 'GitHub Copilot' },
    color: '#1f2328',
    icon: 'github',
    consoleUrl: 'https://github.com/settings/copilot',
  },
  {
    id: 'google',
    routes: ['google'],
    name: { zh: 'Google (Gemini)', en: 'Google (Gemini)' },
    color: '#4285f4',
    icon: 'google',
    consoleUrl: 'https://aistudio.google.com/',
  },
  {
    id: 'google-vertex',
    routes: ['google-vertex'],
    name: { zh: 'Google Vertex AI', en: 'Google Vertex AI' },
    color: '#4285f4',
    icon: 'google-cloud',
    consoleUrl: 'https://console.cloud.google.com/vertex-ai',
  },
  {
    id: 'groq',
    routes: ['groq'],
    name: { zh: 'Groq', en: 'Groq' },
    color: '#f55036',
    icon: 'groq',
    consoleUrl: 'https://console.groq.com/',
  },
  {
    id: 'huggingface',
    routes: ['huggingface'],
    name: { zh: 'Hugging Face', en: 'Hugging Face' },
    color: '#ffd21e',
    icon: 'huggingface',
    consoleUrl: 'https://huggingface.co/settings/billing',
  },
  {
    id: 'meta',
    routes: ['meta'],
    name: { zh: 'Meta (Llama)', en: 'Meta (Llama)' },
    color: '#0668e1',
    icon: 'meta',
    consoleUrl: 'https://llama.meta.com/',
  },
  {
    id: 'minimax',
    routes: ['minimax'],
    name: { zh: 'MiniMax (国际)', en: 'MiniMax (International)' },
    color: '#e21680',
    icon: 'minimax',
    consoleUrl: 'https://platform.minimax.io/console/usage',
  },
  {
    id: 'mistral',
    routes: ['mistral'],
    name: { zh: 'Mistral AI', en: 'Mistral AI' },
    color: '#f97316',
    icon: 'mistral',
    consoleUrl: 'https://console.mistral.ai/',
  },
  {
    id: 'moonshotai',
    routes: ['moonshotai'],
    name: { zh: 'Moonshot AI (国际)', en: 'Moonshot AI (International)' },
    color: '#636ff6',
    icon: 'moonshot',
    consoleUrl: 'https://platform.moonshot.ai/',
  },
  {
    id: 'moonshotai-cn',
    routes: ['moonshotai-cn'],
    name: { zh: 'Moonshot AI (国内)', en: 'Moonshot AI (CN)' },
    color: '#636ff6',
    icon: 'moonshot',
    consoleUrl: 'https://platform.moonshot.cn/',
  },
  {
    id: 'nvidia',
    routes: ['nvidia'],
    name: { zh: 'NVIDIA NIM', en: 'NVIDIA NIM' },
    color: '#76b900',
    icon: 'nvidia',
    consoleUrl: 'https://build.nvidia.com/',
  },
  {
    id: 'openai',
    routes: ['openai'],
    name: { zh: 'OpenAI', en: 'OpenAI' },
    color: '#10a37f',
    icon: 'openai',
    consoleUrl: 'https://platform.openai.com/usage',
  },
  {
    id: 'opencode',
    routes: ['opencode'],
    name: { zh: 'OpenCode', en: 'OpenCode' },
    color: '#3b82f6',
    icon: 'opencode',
    consoleUrl: 'https://opencode.ai/',
  },
  {
    id: 'openrouter',
    routes: ['openrouter'],
    name: { zh: 'OpenRouter', en: 'OpenRouter' },
    color: '#6366f1',
    icon: 'openrouter',
    consoleUrl: 'https://openrouter.ai/activity',
  },
  {
    id: 'radius',
    routes: ['radius'],
    name: { zh: 'Radius', en: 'Radius' },
    color: '#8b5cf6',
    icon: 'radius',
    consoleUrl: 'https://radius.ai/',
  },
  {
    id: 'together',
    routes: ['together'],
    name: { zh: 'Together AI', en: 'Together AI' },
    color: '#0f766e',
    icon: 'together',
    consoleUrl: 'https://api.together.xyz/settings/billing',
  },
  {
    id: 'typesafe',
    routes: ['typesafe'],
    name: { zh: 'TypeSafe', en: 'TypeSafe' },
    color: '#3178c6',
    icon: 'typescript',
    consoleUrl: 'https://typesafe.io/',
  },
  {
    id: 'vercel-ai-gateway',
    routes: ['vercel-ai-gateway'],
    name: { zh: 'Vercel AI Gateway', en: 'Vercel AI Gateway' },
    color: '#000000',
    icon: 'vercel',
    consoleUrl: 'https://vercel.com/dashboard',
  },
  {
    id: 'xai',
    routes: ['xai'],
    name: { zh: 'xAI (Grok)', en: 'xAI (Grok)' },
    color: '#000000',
    icon: 'xai',
    consoleUrl: 'https://console.x.ai/',
  },
]

/** All placeholder adapters, in display order. */
export const placeholderAdapters: readonly ProviderAdapter[] = Object.freeze(
  PLACEHOLDER_SPECS.map(placeholderAdapter),
)
