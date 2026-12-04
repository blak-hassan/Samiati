'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { Database, Download, Fingerprint, Image as ImageIcon, Mail, Wifi } from 'lucide-react';
import { Switch } from '../ui/switch';
import SettingsRow from '../settings/SettingsRow';
import SettingsSection from '../settings/SettingsSection';
import SettingsShell from '../settings/SettingsShell';
import RestoreDefaultsButton, { useChangedLabels } from '../settings/RestoreDefaultsButton';
import { useSettings } from '../../hooks/useSettings';
import { DeviceSettingKey } from '../../lib/settings';
import {
  exportConversationText,
  type ConversationExportTransport,
  type ExportProgress,
} from '../../lib/conversationExport';

interface Props {
  /** Export callback is injected only by a connected, authenticated route. */
  exportAccountData?: (expectedClerkId: string) => Promise<unknown>;
  /** Current identity key used to discard results after an account switch. */
  exportIdentity?: string;
  /** Connected account exists but this environment has no Convex client. */
  exportUnavailable?: boolean;
  exportReady?: boolean;
  listConversations?: ConversationExportTransport['listConversations'];
  listMessages?: ConversationExportTransport['listMessages'];
  onManageAccount?: () => void;
}

/**
 * Data and storage settings.
 *
 * Previously local `useState` — these toggles were lost on every refresh.
 * They are now part of the persisted device settings.
 *
 * Export is injected by the authenticated route so guest/demo mounts never
 * touch Convex. Device preference controls remain available in every mode.
 */
const SettingsDataContent: React.FC<Props> = ({
  exportAccountData,
  exportIdentity,
  exportUnavailable = false,
  exportReady = true,
  listConversations,
  listMessages,
  onManageAccount,
}) => {
  const { settings, updateSetting, resetSetting, resetAll, isChanged } = useSettings();
  const changedLabels = useChangedLabels();
  const [exportingIdentity, setExportingIdentity] = useState<string | null>(null);
  const [exportError, setExportError] = useState<{ identity: string; message: string } | null>(
    null
  );
  const [conversationState, setConversationState] = useState<{
    identity: string;
    status: 'idle' | 'running' | 'partial' | 'error';
    progress: ExportProgress | null;
    message?: string;
  } | null>(null);
  const latestIdentity = useRef<string | null>(exportIdentity ?? null);
  const activeOperation = useRef<{ identity: string; controller: AbortController } | null>(null);
  const isExporting = exportingIdentity === exportIdentity;
  const visibleExportError =
    exportError?.identity === exportIdentity ? (exportError?.message ?? null) : null;

  useLayoutEffect(() => {
    latestIdentity.current = exportIdentity ?? null;
    return () => {
      activeOperation.current?.controller.abort();
      activeOperation.current = null;
      latestIdentity.current = null;
    };
  }, [exportIdentity]);

  const resetKeys = (keys: DeviceSettingKey[]) => {
    keys.forEach((key) => resetSetting(key));
  };

  const handleExport = async () => {
    const initiatingIdentity = exportIdentity;
    if (!exportAccountData || !initiatingIdentity || !exportReady || activeOperation.current)
      return;

    const operation = { identity: initiatingIdentity, controller: new AbortController() };
    activeOperation.current = operation;
    setExportingIdentity(initiatingIdentity);
    setExportError(null);
    try {
      const data = await exportAccountData(initiatingIdentity);
      if (latestIdentity.current !== initiatingIdentity || activeOperation.current !== operation)
        return;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      let url: string | null = null;
      let link: HTMLAnchorElement | null = null;
      try {
        url = URL.createObjectURL(blob);
        link = document.createElement('a');
        link.href = url;
        link.download = `samiati-data-export-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
      } finally {
        link?.remove();
        if (url) URL.revokeObjectURL(url);
      }
    } catch {
      if (latestIdentity.current === initiatingIdentity && activeOperation.current === operation) {
        setExportError({
          identity: initiatingIdentity,
          message: 'Could not prepare the export. Please try again.',
        });
      }
    } finally {
      if (latestIdentity.current === initiatingIdentity && activeOperation.current === operation) {
        setExportingIdentity((current) => (current === initiatingIdentity ? null : current));
      }
      if (activeOperation.current === operation) activeOperation.current = null;
    }
  };

  const handleConversationExport = async () => {
    const identity = exportIdentity;
    if (!identity || !exportReady || !listConversations || !listMessages || activeOperation.current)
      return;
    const operation = { identity, controller: new AbortController() };
    activeOperation.current = operation;
    setConversationState({
      identity,
      status: 'running',
      progress: { requests: 0, records: 0, conversations: 0, messages: 0 },
    });
    try {
      const result = await exportConversationText({ listConversations, listMessages }, identity, {
        signal: operation.controller.signal,
        onProgress: (progress) => {
          if (latestIdentity.current === identity && activeOperation.current === operation)
            setConversationState({ identity, status: 'running', progress });
        },
      });
      if (latestIdentity.current !== identity || activeOperation.current !== operation) return;
      let url: string | null = null;
      let link: HTMLAnchorElement | null = null;
      try {
        url = URL.createObjectURL(
          new Blob([result.ndjson], { type: 'application/x-ndjson;charset=utf-8' })
        );
        link = document.createElement('a');
        link.href = url;
        link.download = `samiati-conversation-text-${new Date().toISOString().slice(0, 10)}.ndjson`;
        document.body.appendChild(link);
        link.click();
      } finally {
        link?.remove();
        if (url) URL.revokeObjectURL(url);
      }
      setConversationState({
        identity,
        status: result.partial ? 'partial' : 'idle',
        progress: result.progress,
        message: result.partial
          ? `Partial archive: ${result.reason}${result.omittedUnknownSenders ? `; ${result.omittedUnknownSenders} unsupported messages omitted` : ''}.`
          : 'Conversation text archive downloaded.',
      });
    } catch (error) {
      if (latestIdentity.current !== identity || activeOperation.current !== operation) return;
      if ((error as { name?: string }).name === 'AbortError')
        setConversationState({
          identity,
          status: 'idle',
          progress: null,
          message: 'Export cancelled. No download was created.',
        });
      else
        setConversationState({
          identity,
          status: 'error',
          progress: null,
          message: 'Could not prepare the conversation export. No download was created.',
        });
    } finally {
      if (activeOperation.current === operation) activeOperation.current = null;
    }
  };

  const cancelConversationExport = () => {
    const operation = activeOperation.current;
    if (!operation || conversationState?.status !== 'running') return;
    operation.controller.abort();
    activeOperation.current = null;
    setConversationState({
      identity: operation.identity,
      status: 'idle',
      progress: null,
      message: 'Export cancelled. No download was created.',
    });
  };

  return (
    <SettingsShell
      title="Data & Storage"
      activeSection="data"
      headerAction={
        <RestoreDefaultsButton changedLabels={changedLabels} onRestore={() => resetAll()} />
      }
    >
      <div className="space-y-8">
        <SettingsSection title="Usage">
          <SettingsRow
            id="data.dataSaver"
            title="Data saver"
            description="Reduce image quality and stop autoplay on mobile data"
            icon={<Wifi className="w-5 h-5" />}
            changed={isChanged('dataSaver')}
            onReset={() => resetKeys(['dataSaver'])}
            control={
              <Switch
                checked={settings.dataSaver}
                onCheckedChange={(checked) => updateSetting('dataSaver', checked)}
                aria-label="Data saver"
                className="data-[state=checked]:bg-primary"
              />
            }
          />
        </SettingsSection>

        <SettingsSection title="Media quality">
          <SettingsRow
            id="data.highQualityUploads"
            title="High quality uploads"
            description="Upload photos and videos in higher resolution"
            icon={<ImageIcon className="w-5 h-5" />}
            changed={isChanged('highQualityUploads')}
            onReset={() => resetKeys(['highQualityUploads'])}
            control={
              <Switch
                checked={settings.highQualityUploads}
                onCheckedChange={(checked) => updateSetting('highQualityUploads', checked)}
                aria-label="High quality uploads"
                className="data-[state=checked]:bg-primary"
              />
            }
          />
          <SettingsRow
            id="data.autoDownloadMedia"
            title="Auto-download media"
            description="Automatically download photos on mobile data"
            icon={<Download className="w-5 h-5" />}
            changed={isChanged('autoDownloadMedia')}
            onReset={() => resetKeys(['autoDownloadMedia'])}
            control={
              <Switch
                checked={settings.autoDownloadMedia}
                onCheckedChange={(checked) => updateSetting('autoDownloadMedia', checked)}
                aria-label="Auto-download media"
                className="data-[state=checked]:bg-primary"
              />
            }
          />
        </SettingsSection>

        <SettingsSection
          title="Your data"
          description="Download a basic account-data export or contact us about a full copy or deletion request."
        >
          <SettingsRow
            id="data.export"
            title="Basic account-data export"
            description={
              visibleExportError ??
              (exportUnavailable
                ? 'Account export is unavailable in this environment.'
                : 'Partial JSON export: profile, posts, comments, likes, follows, notifications and bookmarks. Each list is limited to 1,000 rows; chats, Changa, generation and billing data are not included.')
            }
            icon={<Database className="w-5 h-5" />}
            onClick={exportAccountData && exportIdentity ? handleExport : undefined}
            control={
              <span className="text-xs font-bold text-primary">
                {!exportIdentity
                  ? exportUnavailable
                    ? 'Unavailable'
                    : 'Sign in to export'
                  : !exportReady
                    ? 'Checking account…'
                    : !exportAccountData
                      ? 'Unavailable'
                      : isExporting
                        ? 'Preparing…'
                        : 'Export'}
              </span>
            }
          />
          <SettingsRow
            id="data.conversationExport"
            title="Conversation-text archive"
            description={
              conversationState?.identity === exportIdentity
                ? (conversationState?.message ??
                  (conversationState?.progress
                    ? `Preparing: ${conversationState.progress.conversations} conversations, ${conversationState.progress.messages} messages; ${conversationState.progress.requests} requests.`
                    : ''))
                : 'NDJSON archive; conversation text and user/AI messages only. Incomplete, non-snapshot coverage; maximum 20 MiB, 20,000 records and 1,000 requests. Each request asks for 50 rows; returned pages over 100 rows fail safely.'
            }
            icon={<Database className="w-5 h-5" />}
            onClick={
              conversationState?.identity === exportIdentity &&
              conversationState?.status === 'running'
                ? cancelConversationExport
                : listConversations && listMessages && exportIdentity && exportReady
                  ? handleConversationExport
                  : undefined
            }
            control={
              <span className="text-xs font-bold text-primary">
                {conversationState?.identity === exportIdentity &&
                conversationState?.status === 'running'
                  ? 'Cancel'
                  : !exportIdentity || !exportReady
                    ? exportIdentity && !exportReady
                      ? 'Checking account…'
                      : 'Unavailable'
                    : !listConversations || !listMessages
                      ? 'Unavailable'
                      : 'Export text'}
              </span>
            }
          />
          <SettingsRow
            id="data.deleteRequest"
            title="Request data deletion"
            description="Email Samiati support to request a full copy or deletion of your account data"
            icon={<Mail className="w-5 h-5" />}
            control={
              <a
                className="text-xs font-bold text-primary underline"
                href="mailto:hasb8882@gmail.com?subject=Samiati%20data%20deletion%20request"
              >
                Email request
              </a>
            }
          />
          {onManageAccount ? (
            <SettingsRow
              id="data.manageAccount"
              title="Manage sign-in account"
              description="Manage your sign-in identity with the identity provider. Removing it does not delete Samiati data."
              icon={<Fingerprint className="w-5 h-5" />}
              onClick={onManageAccount}
            />
          ) : null}
          <p className="px-4 text-sm text-muted-foreground">
            For a full data copy or deletion request, contact{' '}
            <a className="text-primary underline" href="mailto:hasb8882@gmail.com">
              hasb8882@gmail.com
            </a>
            .
          </p>
        </SettingsSection>
      </div>
    </SettingsShell>
  );
};

export default function SettingsDataScreen(props: Props) {
  // A readiness transition permanently invalidates the old operation, even
  // when the same account becomes ready again before its request completes.
  const lifecycleKey = `${props.exportIdentity ?? 'disconnected'}:${props.exportReady === false ? 'waiting' : 'ready'}`;
  return <SettingsDataContent key={lifecycleKey} {...props} />;
}
