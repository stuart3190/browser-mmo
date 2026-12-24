import { useEffect, useRef, useState } from 'react';
import type { SocialCommand, SocialView, DirectMessage } from '@mmo/schemas';
import { ChatMessageTextSchema, CharacterNameSchema, GuildNameSchema } from '@mmo/schemas';
import { useGame } from './context';
import { Tabs, Window } from './Window';
import './social.css';

type Tab = 'friends' | 'guild' | 'chat';
type Channel = 'party' | 'zone' | 'say';
type Sender = (value: string) => Promise<boolean>;
type Action = (command: SocialCommand) => Promise<boolean>;

export function SocialWindow() {
  return (
    <Window id="social" title="Social">
      <SocialContent />
    </Window>
  );
}

function SocialContent() {
  const { api, state } = useGame();
  const id = state.character.id;
  const [tab, setTab] = useState<Tab>(state.party.partyId ? 'chat' : 'friends');
  const [contact, setContact] = useState<string>();
  const [view, setView] = useState<SocialView>();
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState(false);
  const thread = tab === 'friends' ? contact : tab === 'guild' ? view?.guild?.id : undefined;
  const revision = state.socialRevision;
  const reconnects = state.reconnects;
  useEffect(() => {
    let current = true;
    // Coalesce change-feed bursts. Only an open panel reads private conversations.
    const timer = setTimeout(() => {
      void api
        .socialView(id, thread)
        .then((data) => {
          if (!current) return;
          setLoadError(false);
          setView(data);
          if (contact && !data.contacts.some((c) => c.id === contact && c.status === 'accepted'))
            setContact(undefined);
        })
        .catch(() => {
          if (current) setLoadError(true);
        });
    }, 80);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [api, id, thread, revision, reconnects, refresh, contact]);

  const act: Action = async (command) => {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      await api.socialCommand(id, command);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.');
      return false;
    } finally {
      setBusy(false);
      setRefresh((n) => n + 1);
    }
  };
  const inbox = view?.contacts.filter((c) => c.status === 'pending_incoming').length ?? 0;
  const guildInvites = view?.invitations.length ?? 0;
  const selected = view?.contacts.find((c) => c.id === contact && c.status === 'accepted');
  return (
    <div className="social-content">
      <Tabs<Tab>
        value={tab}
        onChange={(v) => {
          setTab(v);
          setContact(undefined);
          setError('');
        }}
        options={[
          { id: 'friends', label: inbox ? 'Friends (' + inbox + ')' : 'Friends' },
          { id: 'guild', label: guildInvites ? 'Guild (' + guildInvites + ')' : 'Guild' },
          { id: 'chat', label: 'Chat' },
        ]}
      />
      {loadError && (
        <p role="alert">
          Couldn’t refresh. <button onClick={() => setRefresh((n) => n + 1)}>Retry</button>
        </p>
      )}
      {error && (
        <p className="social-error" role="alert">
          {error}
        </p>
      )}
      {tab === 'chat' ? (
        <PublicChat />
      ) : !view ? (
        !loadError && <p role="status">Loading…</p>
      ) : (
        <fieldset disabled={busy}>
          {tab === 'friends' &&
            (selected ? (
              <>
                <div className="social-row">
                  <button onClick={() => setContact(undefined)}>‹ Friends</button>
                  <strong>{selected.name}</strong>
                </div>
                {view.thread === selected.id ? (
                  <Conversation
                    key={selected.id}
                    messages={view.messages}
                    label={'Message ' + selected.name}
                    send={(body) => act({ kind: 'whisper', friendshipId: selected.id, body })}
                  />
                ) : (
                  <p>Opening conversation…</p>
                )}
              </>
            ) : (
              <>
                <SocialForm
                  label="Character name"
                  button="Add friend"
                  send={(name) => act({ kind: 'request', name })}
                />
                <p className="muted">
                  Friends and messages are shared across your characters. Only accepted friends can
                  message you.
                </p>
                <details>
                  <summary>Blocked players ({view.blocked.length})</summary>
                  <p>
                    Blocking removes the friendship and private messages. It stops requests, direct
                    messages and guild or party invitations across your characters. You can still
                    see each other in shared channels.
                  </p>
                  <SocialForm
                    label="Character to block"
                    button="Block player"
                    send={(name) => act({ kind: 'block', name })}
                  />
                  {view.blocked.map((b) => (
                    <div className="social-row" key={b.heroId}>
                      <strong>{b.name}</strong>
                      <button onClick={() => void act({ kind: 'unblock', heroId: b.heroId })}>
                        Unblock
                      </button>
                    </div>
                  ))}
                </details>
                {view.contacts.length === 0 && (
                  <p>No contacts yet. Enter an adventurer’s name to send a request.</p>
                )}
                {[...view.contacts]
                  .sort(
                    (a, b) =>
                      Number(b.status === 'pending_incoming') -
                      Number(a.status === 'pending_incoming'),
                  )
                  .map((c) => (
                    <div className="social-row" key={c.id}>
                      <strong>{c.name}</strong>
                      {c.status === 'pending_incoming' && (
                        <button onClick={() => void act({ kind: 'accept', friendshipId: c.id })}>
                          Accept
                        </button>
                      )}
                      {c.status === 'pending_outgoing' && <span>Sent</span>}
                      {c.status === 'accepted' && (
                        <button onClick={() => setContact(c.id)}>Message</button>
                      )}
                      <Confirm
                        label="Block"
                        prompt={'Block ' + c.name + ' and erase private messages?'}
                        run={() => act({ kind: 'block', name: c.name })}
                      />
                      {c.status === 'accepted' ? (
                        <Confirm
                          label="Remove"
                          prompt="Remove friend and erase messages?"
                          run={() => act({ kind: 'remove', friendshipId: c.id })}
                        />
                      ) : (
                        <button onClick={() => void act({ kind: 'remove', friendshipId: c.id })}>
                          {c.status === 'pending_incoming' ? 'Decline' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  ))}
              </>
            ))}
          {tab === 'guild' && <GuildPanel view={view} act={act} id={id} />}
        </fieldset>
      )}
    </div>
  );
}

function GuildPanel({ view, act, id }: { view: SocialView; act: Action; id: string }) {
  const guild = view.guild;
  if (!guild)
    return (
      <>
        {view.invitations.map((i) => (
          <div className="social-row" key={i.id}>
            <strong>{i.name}</strong>
            <button onClick={() => void act({ kind: 'join', guildId: i.id })}>Join</button>
            <button onClick={() => void act({ kind: 'decline', guildId: i.id })}>Decline</button>
          </div>
        ))}
        <h3>Found a guild</h3>
        <p>
          Gather up to 50 adventurers under one banner. Each character can join one guild. Joining
          or founding one clears your other invitations.
        </p>
        <SocialForm
          label="Guild name"
          button="Create guild"
          kind="guild"
          send={(name) => act({ kind: 'create', name })}
        />
      </>
    );
  const guildId = guild.id;
  const leader = guild.leaderCharacterId === id;
  return (
    <>
      <h3>
        {guild.name} · {guild.roster.filter((m) => m.rank !== 'invited').length}/50
      </h3>
      {view.thread === guild.id ? (
        <Conversation
          key={guild.id}
          messages={view.messages}
          label="Guild message"
          send={(body) => act({ kind: 'guildChat', guildId, body })}
        />
      ) : (
        <p>Opening guild chat…</p>
      )}
      {leader && (
        <SocialForm
          label="Character name"
          button="Invite"
          send={(name) => act({ kind: 'invite', name, guildId })}
        />
      )}
      {guild.roster.map((m) => (
        <div className="social-row" key={m.id}>
          <strong>
            {m.name}
            {m.rank === 'leader' ? ' · Leader' : m.rank === 'invited' ? ' · Invited' : ''}
          </strong>
          {leader && m.id !== id && (
            <>
              {m.rank === 'member' && (
                <Confirm
                  label="Promote"
                  prompt={'Make ' + m.name + ' leader?'}
                  run={() => act({ kind: 'transfer', guildId, targetId: m.id })}
                />
              )}
              <Confirm
                label={m.rank === 'invited' ? 'Revoke' : 'Remove'}
                prompt={'Remove ' + m.name + '?'}
                run={() => act({ kind: 'kick', guildId, targetId: m.id })}
              />
            </>
          )}
        </div>
      ))}
      {leader ? (
        <Confirm
          label="Disband"
          prompt="Disband guild and erase its messages?"
          run={() => act({ kind: 'disband', guildId })}
        />
      ) : (
        <Confirm
          label="Leave guild"
          prompt="Leave this guild?"
          run={() => act({ kind: 'leave', guildId })}
        />
      )}
    </>
  );
}

function Confirm({
  label,
  prompt,
  run,
}: {
  label: string;
  prompt: string;
  run: () => Promise<boolean>;
}) {
  const [ask, setAsk] = useState(false);
  return ask ? (
    <div className="social-row">
      <span>{prompt}</span>
      <button onClick={() => setAsk(false)}>Cancel</button>
      <button
        onClick={() => {
          setAsk(false);
          void run();
        }}
      >
        Confirm
      </button>
    </div>
  ) : (
    <button onClick={() => setAsk(true)}>{label}</button>
  );
}

function PublicChat() {
  const { state, speak } = useGame();
  const [channel, setChannel] = useState<Channel>(state.party.partyId ? 'party' : 'say');
  const messages = state.chat
    .filter((c) => c.channel === channel)
    .map((c, i) => ({
      id: String(c.sentAt) + '-' + i,
      author: c.from.name,
      body: c.text,
      sentAt: new Date(c.sentAt).toISOString(),
    }));
  return (
    <>
      <Tabs<Channel>
        value={channel}
        onChange={setChannel}
        options={[
          { id: 'say', label: 'Nearby' },
          { id: 'zone', label: 'Zone' },
          { id: 'party', label: 'Party' },
        ]}
      />
      {channel === 'party' && !state.party.partyId ? (
        <p>Join a party from the Party menu to chat with your group.</p>
      ) : (
        <>
          <p className="muted">
            {channel === 'party'
              ? 'Only your party can hear you.'
              : channel === 'zone'
                ? 'Everyone in this zone can hear you.'
                : 'Players within 40 metres can hear you.'}
          </p>
          {state.connection === 'open' ? (
            <Conversation
              key={channel}
              messages={messages}
              label={
                channel === 'party'
                  ? 'Party message'
                  : channel === 'zone'
                    ? 'Zone message'
                    : 'Nearby message'
              }
              send={async (text) => {
                speak(channel, text);
                return true;
              }}
            />
          ) : (
            <p>Chat unavailable while disconnected.</p>
          )}
        </>
      )}
    </>
  );
}

function Conversation({
  messages,
  label,
  send,
}: {
  messages: DirectMessage[];
  label: string;
  send: Sender;
}) {
  const log = useRef<HTMLDivElement>(null);
  const last = messages.at(-1)?.id;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [last]);
  return (
    <>
      <div className="social-history" ref={log} role="log" aria-label={label + ' history'}>
        {!messages.length && <p className="muted">No messages yet.</p>}
        {messages.map((m) => (
          <div key={m.id}>
            <time dateTime={m.sentAt}>
              {new Date(m.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </time>{' '}
            <strong>{m.author}</strong> {m.body}
          </div>
        ))}
      </div>
      <SocialForm label={label} button="Send" kind="chat" send={send} />
    </>
  );
}

function SocialForm({
  label,
  button,
  send,
  kind = 'character',
}: {
  label: string;
  button: string;
  send: Sender;
  kind?: 'chat' | 'character' | 'guild';
}) {
  const [value, setValue] = useState('');
  const [issue, setIssue] = useState('');
  const [pending, setPending] = useState(false);
  const schema =
    kind === 'chat'
      ? ChatMessageTextSchema
      : kind === 'guild'
        ? GuildNameSchema
        : CharacterNameSchema;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const result = schema.safeParse(value.trim());
        if (!result.success) {
          setIssue(
            kind === 'guild'
              ? 'Use 3–32 letters, spaces, apostrophes or hyphens. Start with a letter.'
              : kind === 'character'
                ? 'Use 3–20 letters or apostrophes. Start with a letter.'
                : 'Write a single line of up to 500 characters.',
          );
          return;
        }
        setIssue('');
        setPending(true);
        void send(result.data)
          .then((ok) => {
            if (ok) setValue('');
          })
          .finally(() => setPending(false));
      }}
    >
      <div className="social-row">
        <input
          autoComplete="off"
          maxLength={kind === 'chat' ? 500 : kind === 'guild' ? 32 : 20}
          aria-label={label}
          placeholder={label}
          value={value}
          readOnly={pending}
          onChange={(e) => {
            setValue(e.currentTarget.value);
            setIssue('');
          }}
        />
        <button type="submit" disabled={pending || !value.trim()}>
          {button}
        </button>
      </div>
      {issue && (
        <p role="alert" className="social-error">
          {issue}
        </p>
      )}
    </form>
  );
}
