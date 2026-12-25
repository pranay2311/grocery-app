import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { prepareImage } from '../prepareImage.js'
import ReceiptReview from '../components/ReceiptReview.jsx'

export default function UploadPage() {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [status, setStatus] = useState('idle') // idle | preparing | scanning | review | saving | saved
  const [error, setError] = useState('')

  const [dragging, setDragging] = useState(false)
  const busy = status === 'preparing' || status === 'scanning' || status === 'saving'

  // Free the old preview when a new picture is chosen or the page closes
  useEffect(() => () => URL.revokeObjectURL(preview), [preview])

  async function pickImage(picked) {
    if (!picked || busy) return
    setFile(null)
    setPreview('')
    setReceipt(null)
    setError('')
    setStatus('preparing')
    try {
      const image = await prepareImage(picked)
      setFile(image)
      setPreview(URL.createObjectURL(image))
    } catch (err) {
      setError(err.message)
    }
    setStatus('idle')
  }

  function onPick(e) {
    pickImage(e.target.files?.[0])
    e.target.value = '' // so the same picture can be picked again
  }

  function onDrop(e) {
    e.preventDefault()
    setDragging(false)
    pickImage(e.dataTransfer.files?.[0])
  }

  async function onScan() {
    setStatus('scanning')
    setError('')
    try {
      const data = await api.scanReceipt(file)
      setReceipt(data.receipt)
      setStatus('review')
    } catch (err) {
      setError(err.message)
      setStatus('idle')
    }
  }

  async function onSave(edited) {
    setStatus('saving')
    setError('')
    try {
      await api.saveReceipt(edited)
      setStatus('saved')
    } catch (err) {
      setError(err.message)
      setStatus('review')
    }
  }

  return (
    <section className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false)
        }}
        onDrop={onDrop}
        className={`bg-white rounded-xl border p-4 ${dragging ? 'border-emerald-600' : 'border-slate-200'}`}
      >
        <h2 className="text-sm font-medium mb-2">Photo of your receipt (Kassenbon)</h2>
        <p className="text-xs text-slate-500 mb-2">
          The photo is read by an AI service and then discarded. Please fold or cover card numbers and your name before taking the photo, or crop them out of a picture you upload.
        </p>
        <div className="flex flex-wrap gap-2">
          <PickButton capture="environment" onChange={onPick} disabled={busy}>📷 Take photo</PickButton>
          <PickButton onChange={onPick} disabled={busy}>🖼️ Upload image</PickButton>
        </div>
        <p className="hidden sm:block mt-2 text-xs text-slate-500">On a computer you can also drag a picture here.</p>
        {status === 'preparing' && <p className="mt-4 text-slate-600">Opening picture…</p>}
        {preview && <img src={preview} alt="Receipt preview" className="mt-4 max-h-80 rounded-lg border" />}
        {file && status === 'idle' && (
          <button onClick={onScan} className="mt-4 rounded-lg bg-emerald-600 text-on-accent px-4 py-2 font-medium">
            Read receipt
          </button>
        )}
        {status === 'scanning' && <p className="mt-4 text-slate-600">Reading receipt… this takes a few seconds.</p>}
      </div>

      {error && <p className="text-red-600">{error}</p>}

      {receipt && (status === 'review' || status === 'saving') && (
        <ReceiptReview initial={receipt} onSave={onSave} saving={status === 'saving'} />
      )}

      {status === 'saved' && (
        <p className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-emerald-800">
          Saved! Thanks for adding prices.
        </p>
      )}
    </section>
  )
}

// A file input styled as a button. With `capture`, phones open the camera; without it, the photo library or files.
function PickButton({ children, disabled, ...input }) {
  return (
    <label
      className={`rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 focus-within:ring-2 focus-within:ring-emerald-600 ${
        disabled ? 'opacity-50' : 'cursor-pointer hover:bg-slate-100'
      }`}
    >
      {children}
      <input type="file" accept="image/*" className="sr-only" disabled={disabled} {...input} />
    </label>
  )
}
