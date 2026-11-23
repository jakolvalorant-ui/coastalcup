import { useRef, useState, useCallback } from 'react';
import { Printer, Download, ZoomIn, ZoomOut, X, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import Modal from '../ui/Modal';
import ReceiptDocument from './ReceiptDocument';
import { receipts as receiptsApi } from '../../services/api';

const PAPER_SIZES = [
  { id: '58mm', label: '58mm Thermal' },
  { id: '80mm', label: '80mm Thermal' },
  { id: 'a4', label: 'A4 Paper' },
];

export default function ReceiptPreviewModal({
  open,
  onClose,
  receipt,
  onPrinted,
  allowReprint = true,
}) {
  const printRef = useRef(null);
  const [paperSize, setPaperSize] = useState('80mm');
  const [zoom, setZoom] = useState(100);
  const [printing, setPrinting] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const handlePrint = useCallback(async (retry = 0) => {
    if (!receipt?.id) return;
    setPrinting(true);
    try {
      await receiptsApi.recordPrint(receipt.id, { paperSize, action: receipt.print_count > 0 ? 'reprint' : 'print' });

      const printWindow = window.open('', '_blank', 'width=400,height=700');
      if (!printWindow) {
        throw new Error('Pop-up blocked. Allow pop-ups to print.');
      }

      const content = printRef.current?.innerHTML || '';
      printWindow.document.write(`
        <!DOCTYPE html>
        <html><head>
          <title>Receipt ${receipt.receipt_number}</title>
          <style>
            @page { margin: 0; size: ${paperSize === 'a4' ? 'A4' : paperSize}; }
            body { margin: 0; padding: 8px; font-family: 'Courier New', monospace; font-size: 12px; color: #000; background: #fff; }
            .receipt-document { margin: 0 auto; }
            .receipt-58mm { max-width: 58mm; }
            .receipt-80mm { max-width: 80mm; }
            .receipt-a4 { max-width: 210mm; padding: 20mm; font-size: 14px; }
            .receipt-store-name { font-size: 1.2em; font-weight: bold; text-align: center; margin: 0; }
            .receipt-tagline, .receipt-meta { text-align: center; font-size: 0.85em; margin: 2px 0; color: #333; }
            .receipt-logo { max-height: 48px; display: block; }
            .receipt-divider { border-top: 1px dashed #999; margin: 8px 0; }
            .receipt-row { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; }
            .receipt-item { margin: 6px 0; }
            .receipt-item-header { display: flex; justify-content: space-between; font-weight: 600; }
            .receipt-item-meta { display: flex; justify-content: space-between; font-size: 0.85em; color: #555; }
            .receipt-total { font-weight: bold; font-size: 1.1em; margin-top: 4px; padding-top: 4px; border-top: 1px solid #000; }
            .receipt-discount { color: #080; }
            .receipt-qr { width: 100px; height: 100px; display: block; margin: 8px auto; }
            .receipt-thanks { text-align: center; font-weight: bold; margin: 8px 0 4px; }
            .receipt-policy, .receipt-footer-note { text-align: center; font-size: 0.8em; color: #555; margin: 4px 0; }
            .receipt-codes { text-align: center; margin: 8px 0; }
          </style>
        </head><body>${content}</body></html>
      `);
      printWindow.document.close();
      printWindow.focus();
      printWindow.onload = () => {
        printWindow.print();
        printWindow.onafterprint = () => printWindow.close();
      };
      setTimeout(() => {
        printWindow.print();
      }, 300);

      toast.success(receipt.print_count > 0 ? 'Receipt reprinted' : 'Receipt sent to printer');
      onPrinted?.();
    } catch (e) {
      if (retry < 2) {
        toast.error(`Print failed, retrying... (${retry + 1}/2)`);
        setTimeout(() => handlePrint(retry + 1), 1500);
      } else {
        toast.error(e.response?.data?.error || e.message || 'Print failed');
      }
    } finally {
      setPrinting(false);
    }
  }, [receipt, paperSize, onPrinted]);

  const handleDownloadPdf = async () => {
    if (!receipt?.id) return;
    setDownloading(true);
    try {
      const { data } = await receiptsApi.pdf(receipt.id, paperSize);
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `receipt-${receipt.receipt_number}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('PDF downloaded');
    } catch (e) {
      toast.error(e.response?.data?.error || 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  if (!receipt) return null;

  return (
    <Modal open={open} onClose={onClose} title="Receipt Preview" size="xl">
      <div className="space-y-4 no-print">
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <div className="flex gap-2">
            {PAPER_SIZES.map((s) => (
              <button
                key={s.id}
                onClick={() => setPaperSize(s.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  paperSize === s.id ? 'bg-coastal-orange text-white' : 'bg-coastal-brown/30'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setZoom((z) => Math.max(50, z - 10))} className="p-2 hover:bg-white/10 rounded-lg" title="Zoom out">
              <ZoomOut size={18} />
            </button>
            <span className="text-sm text-coastal-muted w-12 text-center">{zoom}%</span>
            <button onClick={() => setZoom((z) => Math.min(150, z + 10))} className="p-2 hover:bg-white/10 rounded-lg" title="Zoom in">
              <ZoomIn size={18} />
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl overflow-auto max-h-[50vh] p-4 flex justify-center">
          <div ref={printRef} style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}>
            <ReceiptDocument receipt={receipt} paperSize={paperSize} />
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => handlePrint()}
            disabled={printing || !allowReprint}
            className="btn-primary flex-1 flex items-center justify-center gap-2 py-3"
          >
            {receipt.print_count > 0 ? <RotateCcw size={18} /> : <Printer size={18} />}
            {printing ? 'Printing...' : receipt.print_count > 0 ? 'Reprint' : 'Print Receipt'}
          </button>
          <button
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="btn-secondary flex items-center justify-center gap-2 py-3 px-6"
          >
            <Download size={18} />
            {downloading ? '...' : 'PDF'}
          </button>
          <button onClick={onClose} className="btn-secondary flex items-center justify-center gap-2 py-3 px-6">
            <X size={18} /> Close
          </button>
        </div>

        <p className="text-xs text-coastal-muted text-center">
          Receipt #{receipt.receipt_number} · Printed {receipt.print_count || 0} time(s)
          {receipt.reprint_count > 0 && ` · ${receipt.reprint_count} reprint(s)`}
        </p>
      </div>
    </Modal>
  );
}
