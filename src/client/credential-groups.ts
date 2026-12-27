/**
 * The credential groups the settings page renders.
 */

import type { LocalizedText } from '../shared/types.ts'

export type { LocalizedText as BilingualText }

export interface CredentialField {
  readonly ref: string
  readonly label: LocalizedText
}

export interface CredentialGroup {
  readonly id: string
  readonly name: LocalizedText
  readonly docLabel?: LocalizedText
  readonly docUrl?: string
  readonly test?: 'qwen'
  readonly fields: readonly CredentialField[]
}

export const CREDENTIAL_GROUPS: readonly CredentialGroup[] = Object.freeze([
  {
    id: 'aliyun',
    name: {
      zh: '阿里云（千问 Token Plan）',
      en: 'Alibaba Cloud (Qwen Token Plan)',
    },
    docLabel: {
      zh: '如何获取 AccessKey？',
      en: 'How do I get an AccessKey?',
    },
    docUrl:
      'https://github.com/MeiK2333/dsh-model-allowance/blob/master/docs/qwen-token-plen-cn/README.md',
    test: 'qwen',
    fields: [
      {
        ref: 'ALIBABA_CLOUD_ACCESS_KEY_ID',
        label: { zh: 'AccessKey ID', en: 'AccessKey ID' },
      },
      {
        ref: 'ALIBABA_CLOUD_ACCESS_KEY_SECRET',
        label: { zh: 'AccessKey Secret', en: 'AccessKey Secret' },
      },
    ],
  },
])

/** Every reference the page manages, in declaration order. */
export const CREDENTIAL_REFS: readonly string[] = Object.freeze(
  CREDENTIAL_GROUPS.flatMap((group) => group.fields.map((field) => field.ref)),
)
