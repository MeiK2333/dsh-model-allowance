/**
 * The settings page that stores provider balance credentials.
 */
import * as React from 'react'
import { createElement as h } from 'react'
import { errorMessage } from '../shared/time.ts'
import type { LocalizedText, TestCredentialsResult } from '../shared/types.ts'
import {
  CREDENTIAL_GROUPS,
  CREDENTIAL_REFS,
  type CredentialField,
  type CredentialGroup,
} from './credential-groups.ts'
import { activeLanguage } from './locales.ts'
import { getBalanceApi, lookupRemote } from './namespace.ts'
import type { ClientContext, CredentialsRemoteApi, RemoteResult, Translator } from './types.ts'

const STYLES = [
  '.dsh-allowance-cfg{display:flex;flex-direction:column;gap:12px;max-width:720px;',
  'color:var(--dsw-alias-label-primary)}',
  '.dsh-allowance-cfg-title{margin:0;font-size:16px;line-height:24px;font-weight:500;',
  'color:var(--dsw-alias-label-primary)}',
  '.dsh-allowance-cfg-card{display:flex;flex-direction:column;gap:12px;padding:12px 14px;',
  'border:0.5px solid var(--dsw-alias-settings-card-stroke);',
  'background:var(--dsw-alias-settings-card-fill);border-radius:var(--dsw-radius-xl)}',
  '.dsh-allowance-cfg-card-title{margin:0;font-size:14px;line-height:22px;font-weight:500;',
  'color:var(--dsw-alias-label-primary)}',
  '.dsh-allowance-cfg-card-head{display:flex;align-items:center;gap:8px}',
  '.dsh-allowance-cfg-field{display:flex;flex-direction:column;gap:6px}',
  '.dsh-allowance-cfg-field-label{font-size:12px;line-height:18px;font-weight:500;',
  'color:var(--dsw-alias-label-secondary)}',
  '.dsh-allowance-cfg-text{font-size:14px;line-height:22px;',
  'color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
  '.dsh-allowance-cfg-status{display:inline-flex;align-items:center;height:22px;',
  'padding:0 8px;border-radius:var(--dsw-radius-sm);font-size:12px;line-height:18px;',
  'border:0.5px solid var(--dsw-alias-state-success-primary);',
  'color:var(--dsw-alias-state-success-primary)}',
  '.dsh-allowance-cfg-input{box-sizing:border-box;width:100%;height:32px;padding:0 10px;',
  'border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);',
  'font:inherit;font-size:14px;line-height:22px;background:var(--dsw-alias-bg-layer-1);',
  'color:var(--dsw-alias-label-primary)}',
  '.dsh-allowance-cfg-input:focus{outline:none;',
  'border-color:var(--dsw-alias-state-business-primary)}',
  '.dsh-allowance-cfg-input:disabled{opacity:.6;cursor:default}',
  '.dsh-allowance-cfg-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
  '.dsh-allowance-cfg-button{box-sizing:border-box;display:inline-flex;align-items:center;',
  'justify-content:center;height:32px;padding:0 14px;border:none;',
  'border-radius:var(--dsw-radius-md);font:inherit;font-size:14px;line-height:22px;',
  'cursor:pointer}',
  '.dsh-allowance-cfg-button[data-tone="primary"]{',
  'background:var(--dsw-alias-button-primary-fill);',
  'color:var(--dsw-alias-label-primary-foreground)}',
  '.dsh-allowance-cfg-button[data-tone="primary"]:hover:not(:disabled){',
  'background:var(--dsw-alias-button-primary-hover)}',
  '.dsh-allowance-cfg-button[data-tone="secondary"]{',
  'border:0.5px solid var(--dsw-alias-border-l3);background:transparent;',
  'color:var(--dsw-alias-label-primary)}',
  '.dsh-allowance-cfg-button[data-tone="secondary"]:hover:not(:disabled){',
  'background:var(--dsw-alias-interactive-bg-hover-solid)}',
  '.dsh-allowance-cfg-button:disabled{opacity:.5;cursor:default}',
  '.dsh-allowance-cfg-link{font-size:12px;line-height:18px;',
  'color:var(--dsw-alias-state-business-primary);text-decoration:none}',
  '.dsh-allowance-cfg-link:hover{text-decoration:underline}',
  '.dsh-allowance-cfg-saved{margin:0;font-size:12px;line-height:18px;',
  'color:var(--dsw-alias-state-success-primary)}',
  '.dsh-allowance-cfg-error{margin:0;font-size:12px;line-height:18px;',
  'color:var(--dsw-alias-state-error-primary)}',
  '.dsh-allowance-cfg-hint{margin:0;font-size:12px;line-height:18px;',
  'color:var(--dsw-alias-label-tertiary)}',
].join('')

function pick(bilingual: LocalizedText): string {
  return bilingual[activeLanguage()] ?? bilingual.en ?? bilingual.zh
}

async function testGroup(
  group: CredentialGroup,
  drafts: Record<string, string>,
  refId: string,
  refSecret: string,
  t: Translator,
): Promise<TestCredentialsResult> {
  if (group.test !== 'qwen') return { ok: true }
  try {
    const api = await getBalanceApi()
    if (!api || typeof api.testCredentials !== 'function') return { ok: true }
    const result = await api.testCredentials(drafts[refId] ?? '', drafts[refSecret] ?? '')
    if (result.ok && result.value?.ok === true) return { ok: true }
    if (result.ok && result.value?.ok === false) {
      return { ok: false, error: result.value.error ?? t('settings.testRejected') }
    }
    return {
      ok: false,
      error: errorMessage((!result.ok ? result.error : undefined) ?? t('settings.testRejected')),
    }
  } catch (error) {
    return { ok: false, error: errorMessage(error) }
  }
}

function unwrap<T>(response: RemoteResult<T> | undefined): T {
  if (response?.ok) return response.value
  const detail = response && !response.ok ? response.error : undefined
  throw new Error(
    detail instanceof Error
      ? detail.message
      : typeof detail === 'object' && detail !== null && typeof detail.message === 'string'
        ? detail.message
        : typeof detail === 'string'
          ? detail
          : 'the Host refused the call',
  )
}

interface CredentialStatusInfo {
  configured: boolean
  source?: string
  writable: boolean
  masked?: string
}

export interface CredentialsSectionProps {
  ctx: ClientContext
  t: Translator
}

/** The settings section: one credential card per group. */
export function CredentialsSection({ ctx, t }: CredentialsSectionProps): React.ReactNode {
  const credentials = lookupRemote<CredentialsRemoteApi>(ctx, 'credentials')
  const [infos, setInfos] = React.useState<Record<string, CredentialStatusInfo> | undefined>(
    undefined,
  )
  const [drafts, setDrafts] = React.useState<Record<string, string>>({})
  const [editing, setEditing] = React.useState<Record<string, boolean>>({})
  const [busy, setBusy] = React.useState(false)
  const [notice, setNotice] = React.useState<{ tone: 'ok' | 'error'; text: string } | undefined>(
    undefined,
  )

  const load = React.useCallback(async () => {
    if (credentials === undefined) return
    try {
      setInfos(unwrap(await credentials.describe([...CREDENTIAL_REFS])))
    } catch (error) {
      setInfos({})
      setNotice({ tone: 'error', text: `${t('settings.loadFailed')}: ${errorMessage(error)}` })
    }
  }, [credentials, t])

  React.useEffect(() => {
    void load()
  }, [load])

  const resetGroup = (group: CredentialGroup): void => {
    setDrafts((previous) => {
      const next = { ...previous }
      for (const field of group.fields) delete next[field.ref]
      return next
    })
    setEditing((previous) => ({ ...previous, [group.id]: false }))
  }

  const saveGroup = async (group: CredentialGroup): Promise<void> => {
    if (credentials === undefined) return
    const values = group.fields.map((field) => (drafts[field.ref] ?? '').trim())
    if (values.some((value) => value === '')) {
      setNotice({ tone: 'error', text: t('settings.fillAll') })
      return
    }
    setBusy(true)
    setNotice(undefined)
    try {
      const [idField, secretField] = group.fields
      const tested = await testGroup(
        group,
        Object.fromEntries(
          group.fields.map((field) => [field.ref, (drafts[field.ref] ?? '').trim()]),
        ),
        idField.ref,
        secretField.ref,
        t,
      )
      if (!tested.ok) {
        setNotice({ tone: 'error', text: `${t('settings.testFailed')}: ${tested.error}` })
        return
      }
      for (const field of group.fields) {
        unwrap(await credentials.set(field.ref, (drafts[field.ref] ?? '').trim()))
      }
      resetGroup(group)
      setNotice({ tone: 'ok', text: t('settings.saved') })
    } catch (error) {
      setNotice({ tone: 'error', text: `${t('settings.saveFailed')}: ${errorMessage(error)}` })
    } finally {
      setBusy(false)
      await load()
    }
  }

  const deleteGroup = async (group: CredentialGroup): Promise<void> => {
    if (credentials === undefined) return
    setBusy(true)
    setNotice(undefined)
    try {
      for (const field of group.fields) {
        unwrap(await credentials.unset(field.ref))
      }
      resetGroup(group)
      setNotice({ tone: 'ok', text: t('settings.deleted') })
    } catch (error) {
      setNotice({ tone: 'error', text: `${t('settings.deleteFailed')}: ${errorMessage(error)}` })
    } finally {
      setBusy(false)
      await load()
    }
  }

  const renderField = (field: CredentialField, editMode: boolean): React.ReactNode => {
    const info = infos?.[field.ref]
    return h(
      'div',
      { key: field.ref, className: 'dsh-allowance-cfg-field' },
      h(
        editMode ? 'label' : 'div',
        {
          className: 'dsh-allowance-cfg-field-label',
          htmlFor: editMode ? `dsh-allowance-cfg-${field.ref}` : undefined,
        },
        pick(field.label),
      ),
      editMode
        ? h('input', {
            id: `dsh-allowance-cfg-${field.ref}`,
            className: 'dsh-allowance-cfg-input',
            type: 'password',
            autoComplete: 'off',
            spellCheck: false,
            disabled: busy || info?.writable === false,
            value: drafts[field.ref] ?? '',
            onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
              setDrafts((previous) => ({ ...previous, [field.ref]: event.target.value })),
          })
        : h(
            'span',
            { className: 'dsh-allowance-cfg-text' },
            typeof info?.masked === 'string' && info.masked !== '' ? info.masked : '********',
          ),
    )
  }

  const renderGroup = (group: CredentialGroup): React.ReactNode => {
    const allStored = group.fields.every((field) => infos?.[field.ref]?.configured === true)
    const editMode = !allStored || editing[group.id] === true
    return h(
      'section',
      { key: group.id, className: 'dsh-allowance-cfg-card' },
      h(
        'div',
        { className: 'dsh-allowance-cfg-card-head' },
        h('h3', { className: 'dsh-allowance-cfg-card-title' }, pick(group.name)),
        allStored
          ? h('span', { className: 'dsh-allowance-cfg-status' }, t('settings.configured'))
          : null,
      ),
      group.docUrl
        ? h(
            'a',
            {
              className: 'dsh-allowance-cfg-link',
              href: group.docUrl,
              target: '_blank',
              rel: 'noreferrer noopener',
            },
            `${group.docLabel ? pick(group.docLabel) : t('settings.doc')} ↗`,
          )
        : null,
      group.fields.map((field) => renderField(field, editMode)),
      h(
        'div',
        { className: 'dsh-allowance-cfg-actions' },
        editMode
          ? h(
              'button',
              {
                type: 'button',
                className: 'dsh-allowance-cfg-button',
                'data-tone': 'primary',
                disabled: busy,
                onClick: () => void saveGroup(group),
              },
              busy ? t('settings.testing') : t('settings.save'),
            )
          : [
              h(
                'button',
                {
                  type: 'button',
                  key: 'edit',
                  className: 'dsh-allowance-cfg-button',
                  'data-tone': 'secondary',
                  disabled: busy,
                  onClick: () => setEditing((previous) => ({ ...previous, [group.id]: true })),
                },
                t('settings.edit'),
              ),
              h(
                'button',
                {
                  type: 'button',
                  key: 'delete',
                  className: 'dsh-allowance-cfg-button',
                  'data-tone': 'secondary',
                  disabled: busy,
                  onClick: () => void deleteGroup(group),
                },
                t('settings.delete'),
              ),
            ],
        allStored && editMode
          ? h(
              'button',
              {
                type: 'button',
                className: 'dsh-allowance-cfg-button',
                'data-tone': 'secondary',
                disabled: busy,
                onClick: () => resetGroup(group),
              },
              t('settings.cancel'),
            )
          : null,
      ),
    )
  }

  return h(
    React.Fragment,
    null,
    h('style', { key: 'styles' }, STYLES),
    h(
      'div',
      { className: 'dsh-allowance-cfg' },
      h('h2', { className: 'dsh-allowance-cfg-title' }, t('settings.title')),
      credentials === undefined
        ? h('p', { className: 'dsh-allowance-cfg-error' }, t('settings.unavailable'))
        : infos === undefined
          ? h('p', { className: 'dsh-allowance-cfg-hint' }, t('settings.loading'))
          : CREDENTIAL_GROUPS.map((group) => renderGroup(group)),
      notice === undefined
        ? null
        : h(
            'p',
            {
              key: 'notice',
              role: 'status',
              className:
                notice.tone === 'error' ? 'dsh-allowance-cfg-error' : 'dsh-allowance-cfg-saved',
            },
            notice.text,
          ),
    ),
  )
}
