import React, { useMemo, useRef, useState } from 'react';
import { Download, FileText, Search, Trash2, Upload } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { downloadTextFile, formatDateTime, formatFileSize } from '../../lib/utils';
import { ROLE_PERMISSIONS, type AdminDocument, type DocumentCategory } from '../../types';
import {
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Primitives';

export function DocumentsModule() {
  const {
    patients,
    documents,
    activeRole,
    addDocument,
    updateDocument,
    deleteDocument,
    createApprovalRequest,
    notify,
  } = useMediAdmin();

  const canReview = ROLE_PERMISSIONS[activeRole].canReviewDocuments;
  const isAdmin = activeRole === 'Administrator';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [patientId, setPatientId] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Insurance');
  const [notesText, setNotesText] = useState('');
  const [aiResult, setAiResult] = useState<{
    category: DocumentCategory;
    summary: string;
    extractedFields: string;
    confidence: number;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (catFilter !== 'All' && d.category !== catFilter) return false;
      if (statusFilter !== 'All' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.fileName.toLowerCase().includes(q) ||
        (d.patientName || '').toLowerCase().includes(q) ||
        (d.aiSummary || '').toLowerCase().includes(q)
      );
    });
  }, [documents, search, catFilter, statusFilter]);

  const runAiExtraction = async () => {
    if (!selectedFile && !notesText.trim()) {
      setExtractError('Select a file or paste administrative text to analyze.');
      return;
    }
    setExtractError('');
    setExtracting(true);
    try {
      let base64Data: string | undefined;
      let textContent = notesText.trim() || undefined;
      const mimeType = selectedFile?.type || 'text/plain';
      const fileName = selectedFile?.name || 'manual_intake_note.txt';

      if (selectedFile) {
        if (selectedFile.size > 4 * 1024 * 1024) {
          throw new Error('File exceeds 4 MB extraction limit. Attach a smaller scan or paste text.');
        }
        if (mimeType.startsWith('text/') || fileName.endsWith('.csv') || fileName.endsWith('.txt')) {
          textContent = await selectedFile.text();
        } else if (mimeType.startsWith('image/') || mimeType === 'application/pdf') {
          base64Data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const result = String(reader.result || '');
              resolve(result.includes(',') ? result.split(',')[1] : result);
            };
            reader.onerror = () => reject(new Error('Failed to read selected file.'));
            reader.readAsDataURL(selectedFile);
          });
        }
      }

      const res = await fetch('/api/documents/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName, mimeType, textContent, base64Data }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Document extraction failed.');
      }
      setAiResult({
        category: data.category,
        summary: data.summary,
        extractedFields: data.extractedFields,
        confidence: data.confidence,
      });
      setCategory(data.category);
      notify('AI document classification completed. Human review required before approval.', 'info');
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Unable to classify document.');
    } finally {
      setExtracting(false);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const patient = patients.find((p) => p.id === patientId);
    const fileName = selectedFile?.name || `admin_document_${Date.now()}.txt`;
    const created = await addDocument({
      fileName,
      category,
      patientId: patient?.id || '',
      patientName: patient?.fullName || 'Unassigned',
      mimeType: selectedFile?.type || 'text/plain',
      sizeBytes: selectedFile?.size || notesText.length || 128,
      status: 'Pending Review', // Always requires human review — AI never auto-approves
      aiSummary: aiResult?.summary || notesText.slice(0, 200) || 'Uploaded for manual administrative verification.',
      aiExtractedFields: aiResult?.extractedFields || '',
      aiConfidence: aiResult?.confidence,
    });

    if (aiResult && aiResult.confidence < 0.85) {
      await createApprovalRequest({
        requestedAction: 'Verify Low-Confidence Document Extraction',
        module: 'documents',
        entityId: created.id,
        reason: `AI extraction confidence (${Math.round(aiResult.confidence * 100)}%) is below 85% threshold.`,
        aiExplanation: aiResult.summary,
        payloadSummary: `${created.fileName} · Category: ${created.category}`,
      });
    }

    notify(`Uploaded ${created.fileName} with status Pending Review.`);
    setUploadOpen(false);
    setSelectedFile(null);
    setNotesText('');
    setAiResult(null);
  };

  const handleDownloadSummary = (docItem: AdminDocument) => {
    const content = [
      `MediAdmin AI — Administrative Document Record`,
      `File: ${docItem.fileName}`,
      `Category: ${docItem.category}`,
      `Patient: ${docItem.patientName || 'Unassigned'} (${docItem.patientId || 'N/A'})`,
      `Status: ${docItem.status}`,
      `Uploaded: ${docItem.uploadedAt}`,
      `AI Confidence: ${docItem.aiConfidence !== undefined ? `${Math.round(docItem.aiConfidence * 100)}%` : 'Manual upload'}`,
      ``,
      `Summary:`,
      docItem.aiSummary || 'No summary recorded.',
      ``,
      `Extracted Fields:`,
      docItem.aiExtractedFields || 'None',
    ].join('\n');
    downloadTextFile(`${docItem.id}_summary.txt`, content);
  };

  return (
    <div>
      <PageHeader
        title="Document Center"
        description="Upload intake forms, insurance cards, and billing documents with Gemini-assisted classification. All documents require human verification."
        actions={
          <PrimaryButton
            onClick={() => {
              setSelectedFile(null);
              setNotesText('');
              setAiResult(null);
              setExtractError('');
              setPatientId(patients[0]?.id || '');
              setUploadOpen(true);
            }}
          >
            <Upload className="w-4 h-4" />
            <span>Upload Document</span>
          </PrimaryButton>
        }
      />

      <Card className="p-4 mb-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search filename, patient, or extracted content..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="All">All Categories</option>
          <option value="Insurance">Insurance</option>
          <option value="Registration">Registration</option>
          <option value="Billing">Billing</option>
          <option value="Consent">Consent</option>
          <option value="Identity">Identity</option>
          <option value="Other">Other</option>
        </select>
        <select
          aria-label="Filter by review status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="All">All Statuses</option>
          <option value="Pending Review">Pending Review</option>
          <option value="Verified">Verified</option>
          <option value="Needs Correction">Needs Correction</option>
          <option value="Rejected">Rejected</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={FileText} title="No documents uploaded" description="Upload an insurance card, intake packet, or billing PDF to classify and review." />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((d) => (
              <div key={d.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-display text-sm font-semibold text-[#0B1F3A] break-all">{d.fileName}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-medium text-[#0891B2]">{d.category}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">{formatFileSize(d.sizeBytes)}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <StatusText status={d.status} />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Patient: <strong className="font-medium text-slate-700">{d.patientName || 'Unassigned'}</strong>
                    {' · '}Uploaded {formatDateTime(d.uploadedAt)}
                    {d.aiConfidence !== undefined && (
                      <span className="font-mono ml-2 text-[#1D4ED8] tabular-nums">
                        AI confidence {Math.round(d.aiConfidence * 100)}%
                      </span>
                    )}
                  </div>
                  {d.aiSummary && <p className="mt-2 text-xs text-slate-600 leading-relaxed max-w-3xl">{d.aiSummary}</p>}
                  {d.aiExtractedFields && (
                    <div className="mt-1.5 font-mono text-[11px] text-slate-500">{d.aiExtractedFields}</div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  {canReview && d.status !== 'Verified' && (
                    <SecondaryButton
                      onClick={() => updateDocument(d.id, { status: 'Verified' })}
                      className="py-1.5 px-2.5 text-xs"
                    >
                      Verify
                    </SecondaryButton>
                  )}
                  {canReview && d.status === 'Pending Review' && (
                    <SecondaryButton
                      onClick={() => updateDocument(d.id, { status: 'Needs Correction' })}
                      className="py-1.5 px-2.5 text-xs"
                    >
                      Flag Correction
                    </SecondaryButton>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownloadSummary(d)}
                    aria-label={`Download ${d.fileName} summary`}
                    className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => deleteDocument(d.id)}
                      aria-label={`Delete ${d.fileName}`}
                      className="p-2 text-slate-400 hover:text-rose-700 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload & Classify Document"
        subtitle="AI extracts administrative fields for review only — documents are never auto-approved."
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          {extractError && <ErrorBanner message={extractError} onDismiss={() => setExtractError('')} />}

          <div
            className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center cursor-pointer hover:border-[#2563EB] transition-colors"
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.txt,.csv"
              className="hidden"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] || null);
                setAiResult(null);
              }}
            />
            <Upload className="w-5 h-5 text-slate-400 mx-auto mb-2" />
            <div className="text-sm font-medium text-[#0B1F3A]">
              {selectedFile ? selectedFile.name : 'Choose PDF, image, or text document'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {selectedFile ? formatFileSize(selectedFile.size) : 'Up to 4 MB for Gemini extraction'}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Link Patient">
              <select
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className={inputClass}
              >
                <option value="">Unassigned</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.id} — {p.fullName}</option>
                ))}
              </select>
            </Field>
            <Field label="Category" required>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className={inputClass}
              >
                <option value="Insurance">Insurance</option>
                <option value="Registration">Registration</option>
                <option value="Billing">Billing</option>
                <option value="Consent">Consent</option>
                <option value="Identity">Identity</option>
                <option value="Other">Other</option>
              </select>
            </Field>
          </div>

          <Field label="Document Text / Notes (Optional)">
            <textarea
              rows={3}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              placeholder="Paste text excerpt if you want Gemini to classify without attaching a file..."
              className={inputClass}
            />
          </Field>

          <div className="flex items-center justify-between gap-3">
            <SecondaryButton type="button" onClick={runAiExtraction} disabled={extracting}>
              {extracting ? 'Analyzing with Gemini...' : 'Run AI Classification'}
            </SecondaryButton>
            {aiResult && (
              <span className="font-mono text-xs text-emerald-700 tabular-nums">
                Classified: {aiResult.category} ({Math.round(aiResult.confidence * 100)}%)
              </span>
            )}
          </div>

          {aiResult && (
            <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3.5 text-xs space-y-1">
              <div className="font-semibold text-[#0B1F3A]">AI Extraction Preview (Human Review Required)</div>
              <p className="text-slate-700">{aiResult.summary}</p>
              <div className="font-mono text-[11px] text-slate-600">{aiResult.extractedFields}</div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" onClick={() => setUploadOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save to Document Center</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
