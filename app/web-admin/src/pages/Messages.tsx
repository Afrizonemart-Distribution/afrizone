import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../api/client'
import type { TaskChatDetail, TaskChatThread, TaskChatsForTask } from '../api/types'
import PageHeader from '../components/PageHeader'
import Glass from '../components/ui/Glass'
import Button from '../components/ui/Button'
import Textarea from '../components/ui/Textarea'
import AuthedImage from '../components/ui/AuthedImage'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateView'
import './Messages.css'

/**
 * Task chats (server: services/taskChat.ts). Partimers message the team from
 * inside a task while the work is live; staff answer here.
 *
 *   - Waiting on us: Partimer messages with no staff reply, "Need help now" first.
 *   - ?task=<id> narrows the list to one task and opens "Message everyone".
 *   - ?task=<id>&worker=<id> opens one thread (the Telegram alert links here).
 *
 * Built on the console's current kit, like the rest of it. The move to the
 * AZM CRM admin design happens for the whole console in its own PR.
 */

type Scope = 'waiting' | 'open' | 'all'
const SCOPES: { key: Scope; label: string }[] = [
  { key: 'waiting', label: 'Waiting on us' },
  { key: 'open', label: 'Open' },
  { key: 'all', label: 'All, including ended' },
]
const POLL_MS = 8000

function when(iso: string) {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' }) +
        ' ' +
        d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })
}

export default function Messages() {
  const [params, setParams] = useSearchParams()
  const taskFilter = params.get('task')
  const selectedWorker = params.get('worker')
  const [scope, setScope] = useState<Scope>('waiting')
  const [threads, setThreads] = useState<TaskChatThread[] | null>(null)
  const [forTask, setForTask] = useState<TaskChatsForTask | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadList = useCallback(async () => {
    try {
      if (taskFilter) {
        const t = await api.taskChatsForTask(taskFilter)
        setForTask(t)
        setThreads(t.threads)
      } else {
        setForTask(null)
        setThreads(await api.taskChats(scope))
      }
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load messages')
    }
  }, [scope, taskFilter])

  useEffect(() => {
    setThreads(null)
    void loadList()
    const t = setInterval(() => void loadList(), POLL_MS)
    return () => clearInterval(t)
  }, [loadList])

  function open(taskId: string, workerId: string) {
    setParams((p) => {
      const n = new URLSearchParams(p)
      n.set('worker', workerId)
      if (taskFilter || !n.get('task')) n.set('task', taskId)
      return n
    })
  }

  const selectedTask = params.get('task')
  const waiting = (threads ?? []).filter((t) => t.awaiting).length

  return (
    <>
      <PageHeader
        crumb="Operations"
        title="Messages"
        sub={
          taskFilter && forTask
            ? `Chats on “${forTask.task.title}”`
            : 'Partimers message the team from inside a task while the work is live.'
        }
        actions={
          taskFilter ? (
            <Button variant="glass" size="sm" onClick={() => setParams({})}>
              All tasks
            </Button>
          ) : null
        }
      />

      <div className="msg-grid">
        <Glass style={{ padding: 0, overflow: 'hidden' }}>
          {!taskFilter ? (
            <div className="msg-scopes" role="tablist" aria-label="Which chats">
              {SCOPES.map((s) => (
                <button
                  key={s.key}
                  role="tab"
                  aria-selected={scope === s.key}
                  className={`msg-scope ${scope === s.key ? 'on' : ''}`}
                  onClick={() => setScope(s.key)}
                >
                  {s.label}
                  {s.key === 'waiting' && scope === 'waiting' && waiting ? <span className="msg-count">{waiting}</span> : null}
                </button>
              ))}
            </div>
          ) : forTask ? (
            <Announce taskId={forTask.task.id} live={forTask.liveCount} onSent={loadList} />
          ) : null}

          {error ? (
            <ErrorState message={error} onRetry={loadList} />
          ) : !threads ? (
            <LoadingState label="Loading chats…" />
          ) : threads.length === 0 && !(forTask?.notStarted.length) ? (
            <EmptyState
              icon="inbox"
              title={scope === 'waiting' && !taskFilter ? 'Nobody is waiting on a reply' : 'No chats yet'}
              sub="A Partimer's message shows here as soon as it's sent."
            />
          ) : (
            <ul className="msg-list">
              {threads.map((t) => (
                <li key={t.id}>
                  <button
                    className={`msg-row ${selectedTask === t.taskId && selectedWorker === t.workerId ? 'on' : ''}`}
                    onClick={() => open(t.taskId, t.workerId)}
                  >
                    <div className="msg-row-top">
                      <b>{t.workerName}</b>
                      <span className="msg-time">{when(t.lastMessageAt)}</span>
                    </div>
                    <div className="msg-row-task">{t.taskTitle}</div>
                    <div className="msg-row-last">
                      {t.lastMessage ? (t.lastMessage.fromStaff ? 'You: ' : '') + t.lastMessage.body : 'No messages'}
                    </div>
                    <div className="msg-tags">
                      {t.urgent ? <span className="msg-tag urgent">Need help now</span> : null}
                      {!t.urgent && t.awaiting ? <span className="msg-tag wait">Waiting on us</span> : null}
                      {t.state === 'ended' ? <span className="msg-tag">Ended</span> : null}
                    </div>
                  </button>
                </li>
              ))}
              {forTask?.notStarted.map((w) => (
                <li key={w.workerId}>
                  <button
                    className={`msg-row ${selectedWorker === w.workerId ? 'on' : ''}`}
                    onClick={() => open(forTask.task.id, w.workerId)}
                  >
                    <div className="msg-row-top">
                      <b>{w.workerName}</b>
                    </div>
                    <div className="msg-row-last">Working on this task. No messages yet.</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Glass>

        <Glass style={{ padding: 0, overflow: 'hidden' }}>
          {selectedTask && selectedWorker ? (
            <Thread key={`${selectedTask}/${selectedWorker}`} taskId={selectedTask} workerId={selectedWorker} onChange={loadList} />
          ) : (
            <EmptyState icon="mail" title="Pick a chat" sub="Choose a Partimer on the left to read and reply." />
          )}
        </Glass>
      </div>
    </>
  )
}

function Thread({ taskId, workerId, onChange }: { taskId: string; workerId: string; onChange: () => void }) {
  const [chat, setChat] = useState<TaskChatDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const count = chat?.messages.length ?? 0

  const load = useCallback(async () => {
    try {
      setChat(await api.taskChat(taskId, workerId))
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load this chat')
    }
  }, [taskId, workerId])

  useEffect(() => {
    void load()
    const t = setInterval(() => void load(), POLL_MS)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [count])

  async function send() {
    const body = text.trim()
    if (!body) return
    setBusy(true)
    setError(null)
    try {
      const m = await api.sendTaskChat(taskId, workerId, body)
      setChat((c) => (c ? { ...c, urgent: false, messages: [...c.messages, m] } : c))
      setText('')
      onChange()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Message not sent')
    } finally {
      setBusy(false)
    }
  }

  if (!chat && error) return <ErrorState message={error} onRetry={load} />
  if (!chat) return <LoadingState label="Loading chat…" />

  return (
    <div className="msg-thread">
      <div className="msg-thread-head">
        <div>
          <b>{chat.worker?.name ?? 'Partimer'}</b>
          <div className="msg-sub">
            {chat.task?.title}
            {chat.worker?.phone ? ` · ${chat.worker.phone}` : ''}
          </div>
        </div>
        {chat.urgent ? <span className="msg-tag urgent">Need help now</span> : null}
        {!chat.canWrite ? <span className="msg-tag">Work ended: read-only</span> : null}
      </div>

      <div className="msg-body">
        {chat.messages.length === 0 ? <div className="msg-sub" style={{ textAlign: 'center' }}>No messages yet.</div> : null}
        {chat.messages.map((m) => (
          <div key={m.id} className={`msg-b ${m.fromStaff ? 'staff' : 'worker'} ${m.urgent ? 'urgent' : ''}`}>
            {m.fromStaff ? (
              <div className="msg-who">
                {m.senderName}
                {m.kind === 'ANNOUNCE' ? ' · to everyone on the task' : ''}
              </div>
            ) : null}
            <div className="msg-bubble">
              {m.photoUrl ? <AuthedImage url={m.photoUrl} alt="Photo from the chat" variant="full" style={{ maxWidth: 260, borderRadius: 10 }} /> : null}
              {m.body ? <div>{m.body}</div> : null}
            </div>
            <div className="msg-time">{when(m.createdAt)}</div>
          </div>
        ))}
        <div ref={end} />
      </div>

      {error ? <div className="msg-error">{error}</div> : null}
      {chat.canWrite ? (
        <div className="msg-composer">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Reply to the Partimer"
            rows={2}
            maxLength={2000}
            aria-label="Reply"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
          />
          <Button variant="primary" icon="send" loading={busy} disabled={!text.trim()} onClick={send}>
            Send
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function Announce({ taskId, live, onSent }: { taskId: string; live: number; onSent: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  async function send() {
    const body = text.trim()
    if (!body) return
    setBusy(true)
    setNote(null)
    try {
      const r = await api.announceTaskChat(taskId, body)
      setNote(`Sent to ${r.sent} Partimer${r.sent === 1 ? '' : 's'}.`)
      setText('')
      onSent()
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : 'Not sent')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="msg-announce">
      <b>Message everyone on this task</b>
      <div className="msg-sub">
        {live === 0 ? 'Nobody is working on it right now.' : `Goes to all ${live} Partimer${live === 1 ? '' : 's'} working on it.`}
      </div>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. The pickup moved to 3pm"
        rows={2}
        maxLength={2000}
        aria-label="Message to everyone on this task"
        disabled={live === 0}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Button variant="primary" size="sm" icon="send" loading={busy} disabled={!text.trim() || live === 0} onClick={send}>
          Send to everyone
        </Button>
        {note ? <span className="msg-sub">{note}</span> : null}
      </div>
    </div>
  )
}
