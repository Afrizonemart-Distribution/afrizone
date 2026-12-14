import { useEffect, useRef, useState } from 'react'
import { api, ApiError, fetchAuthedObjectUrl } from '../api/client'
import type { TaskAttachment } from '../api/types'
import Button from './ui/Button'
import Modal from './ui/Modal'
import { ErrorState, LoadingState } from './ui/StateView'

/** What a task file input accepts. The server checks the bytes again. */
export const TASK_FILE_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'
export const MAX_TASK_FILES = 10
const MAX_BYTES = 10 * 1024 * 1024

/** Says what is wrong with a file before it is sent, or null when it is fine. */
export function taskFileProblem(f: File): string | null {
  if (f.size > MAX_BYTES) return `${f.name} is over 10 MB`
  if (f.type && !TASK_FILE_ACCEPT.split(',').includes(f.type)) return `${f.name} is not a photo or PDF`
  return null
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

/** Opens a task file in a new tab. The file is behind the API's auth, so it is fetched first. */
export async function openTaskFile(a: TaskAttachment) {
  // Opened before the fetch so the browser does not treat it as a pop-up.
  const tab = window.open('', '_blank')
  try {
    const { url } = await fetchAuthedObjectUrl(a.url)
    if (tab) tab.location.href = url
    else window.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch {
    tab?.close()
    throw new Error(`Could not open ${a.filename}`)
  }
}

/**
 * The files attached to a task, such as the invoice of an order a Partimer is
 * sent to source. Staff can view, add and remove them here; the Partimer sees
 * them in the app once accepted for the task.
 */
export default function TaskFilesButton({ taskId }: { taskId: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="glass" size="sm" icon="file" onClick={() => setOpen(true)}>
        Files
      </Button>
      {open && <TaskFilesDialog taskId={taskId} onClose={() => setOpen(false)} />}
    </>
  )
}

function TaskFilesDialog({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const [files, setFiles] = useState<TaskAttachment[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  function load() {
    setLoadError(null)
    api
      .task(taskId)
      .then((t) => setFiles(t.attachments ?? []))
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not load files'))
  }
  useEffect(load, [taskId])

  async function add(list: FileList | null) {
    if (!list || !files) return
    setError(null)
    const chosen = [...list]
    const problem = chosen.map(taskFileProblem).find(Boolean)
    if (problem) return setError(problem)
    if (files.length + chosen.length > MAX_TASK_FILES) {
      return setError(`A task can have at most ${MAX_TASK_FILES} files`)
    }
    setBusy(true)
    try {
      for (const f of chosen) {
        const row = await api.uploadTaskAttachment(taskId, f)
        setFiles((prev) => [...(prev ?? []), row])
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Upload failed')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove(a: TaskAttachment) {
    setError(null)
    setBusy(true)
    try {
      await api.deleteTaskAttachment(taskId, a.id)
      setFiles((prev) => (prev ?? []).filter((x) => x.id !== a.id))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not remove the file')
    } finally {
      setBusy(false)
    }
  }

  async function view(a: TaskAttachment) {
    setError(null)
    try {
      await openTaskFile(a)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the file')
    }
  }

  return (
    <Modal
      open
      title="Task files"
      subtitle="Order invoices and anything else the Partimer needs. They see these once you accept them."
      onClose={onClose}
    >
      {loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : !files ? (
        <LoadingState label="Loading files…" />
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {files.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>No files yet.</p>
          )}
          {files.map((a) => (
            <div key={a.id} className="taskfile">
              <div style={{ minWidth: 0 }}>
                <div className="taskfile-name">{a.filename}</div>
                <div className="taskfile-meta">
                  {a.contentType === 'application/pdf' ? 'PDF' : 'Photo'} · {formatBytes(a.sizeBytes)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button variant="glass" size="sm" onClick={() => view(a)}>
                  View
                </Button>
                <Button variant="glass" size="sm" disabled={busy} onClick={() => remove(a)}>
                  Remove
                </Button>
              </div>
            </div>
          ))}
          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}
          <div>
            <input
              ref={input}
              type="file"
              accept={TASK_FILE_ACCEPT}
              multiple
              hidden
              onChange={(e) => add(e.target.files)}
            />
            <Button
              variant="primary"
              size="sm"
              icon="plus"
              loading={busy}
              disabled={files.length >= MAX_TASK_FILES}
              onClick={() => input.current?.click()}
            >
              Add a file
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
