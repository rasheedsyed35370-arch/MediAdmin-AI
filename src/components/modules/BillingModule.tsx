import React, { useMemo, useState } from 'react';
import { CreditCard, Download, Plus, Printer, Search } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { offsetDateISO, todayISO } from '../../data/seedData';
import { downloadTextFile, formatCurrency } from '../../lib/utils';
import { ROLE_PERMISSIONS, type Bill, type PaymentMethod } from '../../types';
import {
  Card,
  EmptyState,
  Field,
  inputClass,
  KpiCard,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Primitives';

export function BillingModule() {
  const {
    patients,
    departments,
    bills,
    payments,
    settings,
    activeRole,
    addBill,
    recordPayment,
    notify,
  } = useMediAdmin();

  const canManage = ROLE_PERMISSIONS[activeRole].canManageBilling;

  const [tab, setTab] = useState<'invoices' | 'payments'>('invoices');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [createOpen, setCreateOpen] = useState(false);
  const [payBill, setPayBill] = useState<Bill | null>(null);
  const [invoiceBill, setInvoiceBill] = useState<Bill | null>(null);

  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Card (Simulated)');
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    patientId: '',
    serviceName: '',
    department: departments[0]?.name || 'Internal Medicine',
    amount: 450,
    insuranceCovered: 200,
    dueDate: offsetDateISO(30),
  });

  const stats = useMemo(() => {
    const totalBilled = bills.reduce((s, b) => s + b.amount, 0);
    const totalCollected = bills.reduce((s, b) => s + b.paidAmount, 0);
    const totalBalance = bills.reduce((s, b) => s + b.balance, 0);
    const insuranceCovered = bills.reduce((s, b) => s + (b.insuranceCovered || 0), 0);
    return { totalBilled, totalCollected, totalBalance, insuranceCovered };
  }, [bills]);

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.invoiceNumber.toLowerCase().includes(q) ||
        b.patientName.toLowerCase().includes(q) ||
        b.patientId.toLowerCase().includes(q) ||
        b.serviceName.toLowerCase().includes(q)
      );
    });
  }, [bills, search, statusFilter]);

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const patient = patients.find((p) => p.id === form.patientId);
    if (!patient) return setFormError('Select a patient.');
    if (!form.serviceName.trim()) return setFormError('Enter service description.');
    if (form.amount <= 0) return setFormError('Amount must be greater than zero.');

    const covered = Math.min(form.amount, Math.max(0, form.insuranceCovered));
    const balance = Math.max(0, form.amount - covered);
    await addBill({
      patientId: patient.id,
      patientName: patient.fullName,
      serviceName: form.serviceName,
      department: form.department,
      amount: form.amount,
      insuranceCovered: covered,
      paidAmount: 0,
      balance,
      issuedDate: todayISO(),
      dueDate: form.dueDate,
      status: balance === 0 ? 'Paid' : 'Unpaid',
    });
    notify(`Generated invoice for ${patient.fullName}.`);
    setCreateOpen(false);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payBill || payAmount <= 0) return;
    await recordPayment(payBill.id, payAmount, payMethod);
    setPayBill(null);
  };

  const handleDownloadInvoice = (b: Bill) => {
    const text = [
      `${settings.facilityName}`,
      `ADMINISTRATIVE INVOICE (SIMULATED DEMONSTRATION)`,
      `--------------------------------------------------`,
      `Invoice Number:     ${b.invoiceNumber}`,
      `Issued Date:        ${b.issuedDate}`,
      `Due Date:           ${b.dueDate}`,
      `Status:             ${b.status}`,
      ``,
      `Patient:            ${b.patientName} (${b.patientId})`,
      `Department:         ${b.department || 'General'}`,
      `Service:            ${b.serviceName}`,
      ``,
      `Gross Charge:       ${formatCurrency(b.amount)}`,
      `Insurance Covered:  -${formatCurrency(b.insuranceCovered || 0)}`,
      `Payments Received:  -${formatCurrency(b.paidAmount)}`,
      `Outstanding Due:    ${formatCurrency(b.balance)}`,
      ``,
      `Note: Simulated payment ledger for demonstration only.`,
    ].join('\n');
    downloadTextFile(`${b.invoiceNumber}.txt`, text);
  };

  return (
    <div>
      <PageHeader
        title="Billing & Payments"
        description="Generate invoices, track outstanding balances, simulate payments, and print clean billing statements."
        actions={
          <>
            <div className="flex items-center gap-1 p-1 segmented-dark rounded-xl">
              <button
                type="button"
                onClick={() => setTab('invoices')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-all ${
                  tab === 'invoices'
                    ? 'bg-gradient-to-r from-[#1769FF] to-[#00D9FF] text-[#F4F9FF] shadow-[0_0_14px_rgba(0,217,255,0.35)]'
                    : 'text-[#8BEAFF]/75 hover:text-[#F4F9FF] hover:bg-white/5'
                }`}
              >
                Invoices
              </button>
              <button
                type="button"
                onClick={() => setTab('payments')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-all ${
                  tab === 'payments'
                    ? 'bg-gradient-to-r from-[#1769FF] to-[#00D9FF] text-[#F4F9FF] shadow-[0_0_14px_rgba(0,217,255,0.35)]'
                    : 'text-[#8BEAFF]/75 hover:text-[#F4F9FF] hover:bg-white/5'
                }`}
              >
                Payment Ledger
              </button>
            </div>
            {canManage && (
              <PrimaryButton
                onClick={() => {
                  setForm({
                    patientId: patients[0]?.id || '',
                    serviceName: '',
                    department: departments[0]?.name || 'Internal Medicine',
                    amount: 450,
                    insuranceCovered: 200,
                    dueDate: offsetDateISO(30),
                  });
                  setFormError('');
                  setCreateOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                <span>Generate Bill</span>
              </PrimaryButton>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Total Billed" value={formatCurrency(stats.totalBilled)} meta={`${bills.length} invoices issued`} tone="navy" />
        <KpiCard label="Insurance Covered" value={formatCurrency(stats.insuranceCovered)} meta="Estimated payer share" tone="cyan" />
        <KpiCard label="Payments Collected" value={formatCurrency(stats.totalCollected)} meta="Simulated settlements" tone="emerald" />
        <KpiCard label="Outstanding Balance" value={formatCurrency(stats.totalBalance)} meta="Awaiting payment" tone="rose" />
      </div>

      {tab === 'invoices' ? (
        <>
          <Card className="p-4 mb-5 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice number, patient, or service..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter by bill status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="All">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Pending">Pending</option>
            </select>
          </Card>

          <Card className="overflow-hidden">
            {filteredBills.length === 0 ? (
              <EmptyState icon={CreditCard} title="No invoices found" description="Create a new patient bill to begin tracking balances." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                      <th className="py-3 px-4 whitespace-nowrap">Invoice</th>
                      <th className="py-3 px-4 whitespace-nowrap">Patient</th>
                      <th className="py-3 px-4 whitespace-nowrap">Service</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Balance</th>
                      <th className="py-3 px-4 whitespace-nowrap">Due</th>
                      <th className="py-3 px-4 whitespace-nowrap">Status</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredBills.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-xs font-medium text-[#1D4ED8] whitespace-nowrap">
                          {b.invoiceNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#0B1F3A]">{b.patientName}</div>
                          <div className="font-mono text-xs text-slate-400">{b.patientId}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 max-w-[220px] truncate">{b.serviceName}</td>
                        <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#0B1F3A] whitespace-nowrap">
                          {formatCurrency(b.amount)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-right font-semibold tabular-nums whitespace-nowrap text-rose-700">
                          {formatCurrency(b.balance)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {b.dueDate}
                        </td>
                        <td className="py-3 px-4"><StatusText status={b.status} /></td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canManage && b.balance > 0 && (
                              <SecondaryButton
                                onClick={() => {
                                  setPayBill(b);
                                  setPayAmount(b.balance);
                                }}
                                className="py-1 px-2 text-xs"
                              >
                                Record Payment
                              </SecondaryButton>
                            )}
                            <button
                              type="button"
                              onClick={() => setInvoiceBill(b)}
                              className="text-xs font-medium text-[#1D4ED8] hover:underline px-1.5 cursor-pointer"
                            >
                              Invoice
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <Card className="overflow-hidden">
          {payments.length === 0 ? (
            <EmptyState icon={CreditCard} title="No payments recorded" description="Record a simulated payment against any open invoice." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">Reference</th>
                    <th className="py-3 px-4 whitespace-nowrap">Invoice</th>
                    <th className="py-3 px-4 whitespace-nowrap">Patient</th>
                    <th className="py-3 px-4 whitespace-nowrap">Method</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                    <th className="py-3 px-4 whitespace-nowrap">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-mono text-xs text-[#1D4ED8]">{p.reference}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">{p.invoiceNumber || p.billId}</td>
                      <td className="py-3 px-4 font-medium text-[#0B1F3A]">{p.patientName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{p.method}</td>
                      <td className="py-3 px-4 font-mono text-xs text-right font-semibold text-emerald-700 tabular-nums">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                        {p.paidAt.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Generate Bill Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Generate New Bill">
        <form onSubmit={handleCreateBill} className="space-y-4">
          {formError && <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">{formError}</div>}
          <Field label="Patient" required>
            <select
              value={form.patientId}
              onChange={(e) => setForm({ ...form, patientId: e.target.value })}
              className={inputClass}
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.id} — {p.fullName}</option>
              ))}
            </select>
          </Field>
          <Field label="Service Description" required>
            <input
              type="text"
              value={form.serviceName}
              onChange={(e) => setForm({ ...form, serviceName: e.target.value })}
              placeholder="e.g. Outpatient Consultation & Lab Panel"
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Department">
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className={inputClass}
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Due Date" required>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Gross Amount (USD)" required>
              <input
                type="number"
                min={1}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className={inputClass}
              />
            </Field>
            <Field label="Insurance Coverage (USD)">
              <input
                type="number"
                min={0}
                value={form.insuranceCovered}
                onChange={(e) => setForm({ ...form, insuranceCovered: Number(e.target.value) })}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-sm">
            <span className="text-slate-600">Patient balance due</span>
            <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">
              {formatCurrency(Math.max(0, form.amount - Math.min(form.amount, form.insuranceCovered)))}
            </span>
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" onClick={() => setCreateOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Issue Invoice</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Simulated Payment Modal */}
      <Modal
        open={Boolean(payBill)}
        onClose={() => setPayBill(null)}
        title="Record Simulated Payment"
        subtitle={payBill ? `${payBill.invoiceNumber} · Open balance ${formatCurrency(payBill.balance)}` : ''}
      >
        {payBill && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <p className="text-xs text-slate-500 rounded-lg bg-slate-50 border border-slate-200 p-3">
              Demonstration mode: payments are recorded locally in the billing ledger without charging real cards or bank accounts.
            </p>
            <Field label="Payment Amount (USD)" required>
              <input
                type="number"
                min={1}
                max={payBill.balance}
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className={inputClass}
              />
            </Field>
            <Field label="Payment Method" required>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className={inputClass}
              >
                <option value="Card (Simulated)">Card (Simulated)</option>
                <option value="Bank Transfer (Simulated)">Bank Transfer (Simulated)</option>
                <option value="Insurance Claim">Insurance Claim</option>
                <option value="Cash Desk">Cash Desk</option>
              </select>
            </Field>
            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
              <SecondaryButton type="button" onClick={() => setPayBill(null)}>Cancel</SecondaryButton>
              <PrimaryButton type="submit">Confirm Simulated Payment</PrimaryButton>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Invoice Modal */}
      <Modal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        title={invoiceBill ? `Invoice ${invoiceBill.invoiceNumber}` : 'Invoice'}
        maxWidth="max-w-2xl"
      >
        {invoiceBill && (
          <div className="space-y-5">
            <div className="border border-slate-200 rounded-xl p-6 bg-white">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0B1F3A]">{settings.facilityName}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Administrative Billing Statement (Demonstration)</p>
                </div>
                <div className="text-right">
                  <div className="font-mono text-sm font-semibold text-[#1D4ED8]">{invoiceBill.invoiceNumber}</div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">Issued {invoiceBill.issuedDate}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 py-4 text-sm border-b border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">Billed To</div>
                  <div className="font-semibold text-[#0B1F3A] mt-0.5">{invoiceBill.patientName}</div>
                  <div className="font-mono text-xs text-slate-500">{invoiceBill.patientId}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Due Date</div>
                  <div className="font-mono font-medium text-[#0B1F3A] mt-0.5">{invoiceBill.dueDate}</div>
                  <div className="mt-1"><StatusText status={invoiceBill.status} /></div>
                </div>
              </div>
              <div className="py-4 space-y-2.5 text-sm border-b border-slate-200">
                <div className="flex justify-between">
                  <span className="text-slate-700">{invoiceBill.serviceName}</span>
                  <span className="font-mono tabular-nums">{formatCurrency(invoiceBill.amount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Estimated Insurance Adjustment</span>
                  <span className="font-mono tabular-nums">-{formatCurrency(invoiceBill.insuranceCovered || 0)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Payments Received</span>
                  <span className="font-mono tabular-nums">-{formatCurrency(invoiceBill.paidAmount)}</span>
                </div>
              </div>
              <div className="pt-4 flex justify-between items-center">
                <span className="font-display font-semibold text-[#0B1F3A]">Balance Due</span>
                <span className="font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                  {formatCurrency(invoiceBill.balance)}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 no-print">
              <SecondaryButton onClick={() => handleDownloadInvoice(invoiceBill)}>
                <Download className="w-4 h-4" />
                <span>Download Statement</span>
              </SecondaryButton>
              <PrimaryButton onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                <span>Print Invoice</span>
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
