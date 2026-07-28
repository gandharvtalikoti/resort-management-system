'use client';

import { useState, useEffect } from 'react';
import { getBills, getLiveBill } from '@/lib/api';
import jsPDF from 'jspdf';

export default function BillsPage() {
  const [bills, setBills] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedBill, setSelectedBill] = useState<any | null>(null);
  const [liveRoomId, setLiveRoomId] = useState('');
  const [generatingLive, setGeneratingLive] = useState(false);

  useEffect(() => {
    // Check if we came from a "Generate Bill" button on the rooms page
    const params = new URLSearchParams(window.location.search);
    const roomId = params.get('room_id');
    if (roomId) {
      setLiveRoomId(roomId);
      handleLiveBill(roomId);
    }
    loadBills();
  }, []);

  const loadBills = async () => {
    try {
      const data = await getBills();
      setBills(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load bills');
    } finally {
      setLoading(false);
    }
  };

  const handleLiveBill = async (roomId: string) => {
    setGeneratingLive(true);
    try {
      const bill = await getLiveBill(roomId);
      setSelectedBill(bill);
    } catch (err: any) {
      alert('Failed to generate live bill: ' + err.message);
    } finally {
      setGeneratingLive(false);
    }
  };

  const generatePDF = async (bill: any) => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;

    // ── Load and add logo ──
    try {
      const response = await fetch('/logo.png');
      const blob = await response.blob();
      const reader = new FileReader();
      const logoDataUrl: string = await new Promise((resolve) => {
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
      doc.addImage(logoDataUrl, 'PNG', margin, margin - 5, 20, 20);
    } catch {
      // If logo fails to load, continue without it
    }

    // ── Header (shifted right to accommodate logo) ──
    const headerX = margin + 24;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.text('Buddha Village', headerX, margin + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text('Resort & Retreat', headerX, margin + 11);

    // Invoice title right-aligned
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('INVOICE', pageWidth - margin, margin + 5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    const date = new Date(bill.created_at).toLocaleDateString('en-IN', {
      day: '2-digit', month: 'long', year: 'numeric'
    });
    doc.text(`Date: ${date}`, pageWidth - margin, margin + 12, { align: 'right' });
    doc.text(`Bill ID: ${bill.id.substring(0, 8).toUpperCase()}`, pageWidth - margin, margin + 17, { align: 'right' });

    // Separator line
    doc.setDrawColor(200, 180, 100);
    doc.setLineWidth(0.5);
    doc.line(margin, margin + 22, pageWidth - margin, margin + 22);

    // ── Guest Details ──
    let y = margin + 32;
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('GUEST DETAILS', margin, y);
    y += 8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Guest Name:`, margin, y);
    doc.setFont('helvetica', 'bold');
    doc.text(bill.guest_name, margin + 32, y);
    doc.setFont('helvetica', 'normal');
    doc.text(`Room:`, pageWidth - margin - 50, y);
    doc.setFont('helvetica', 'bold');
    doc.text(bill.room_names?.join(', ') || '', pageWidth - margin - 35, y);
    y += 8;

    doc.setFont('helvetica', 'normal');
    doc.text(`Session ID: ${bill.session_id?.substring(0, 8) || 'N/A'}`, margin, y);
    y += 10;

    // ── Items Table ──
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('ORDER DETAILS', margin, y);
    y += 8;

    // Table header
    doc.setFillColor(45, 45, 50);
    doc.rect(margin, y - 5, pageWidth - 2 * margin, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Item', margin + 3, y);
    doc.text('Qty', margin + 90, y);
    doc.text('Price', margin + 110, y);
    doc.text('Total', pageWidth - margin - 3, y, { align: 'right' });
    y += 7;

    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');

    let items: any[] = [];
    try {
      items = JSON.parse(bill.items_json || '[]');
    } catch { /* empty */ }

    if (items.length === 0) {
      doc.setTextColor(150, 150, 150);
      doc.text('No items recorded', margin + 3, y + 3);
      y += 10;
    } else {
      items.forEach((item: any, idx: number) => {
        const isAlt = idx % 2 === 0;
        if (isAlt) {
          doc.setFillColor(248, 248, 248);
          doc.rect(margin, y - 4, pageWidth - 2 * margin, 7, 'F');
        }
        doc.setTextColor(0, 0, 0);
        doc.text(item.name || '', margin + 3, y);
        doc.text(String(item.quantity || 0), margin + 92, y);
        doc.text(`Rs.${(item.price || 0).toFixed(2)}`, margin + 110, y);
        doc.text(`Rs.${(item.total || 0).toFixed(2)}`, pageWidth - margin - 3, y, { align: 'right' });
        y += 7;

        if (y > 260) {
          doc.addPage();
          y = 20;
        }
      });
    }

    // ── Total ──
    y += 5;
    doc.setDrawColor(200, 180, 100);
    doc.setLineWidth(0.3);
    doc.line(margin + 100, y, pageWidth - margin, y);
    y += 7;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Total Amount:', margin + 100, y);
    doc.setTextColor(180, 140, 20);
    doc.text(`Rs.${(bill.amount || 0).toFixed(2)}`, pageWidth - margin - 3, y, { align: 'right' });

    // ── Footer ──
    const footerY = doc.internal.pageSize.getHeight() - 20;
    doc.setDrawColor(200, 180, 100);
    doc.setLineWidth(0.3);
    doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);

    doc.setTextColor(150, 150, 150);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Thank you for staying at Buddha Village.', pageWidth / 2, footerY, { align: 'center' });
    doc.text('We hope to see you again!', pageWidth / 2, footerY + 4, { align: 'center' });

    doc.save(`Bill_${bill.guest_name}_${bill.room_names?.[0] || 'Room'}_${new Date(bill.created_at).toISOString().split('T')[0]}.pdf`);
  };

  const parsedItems = (bill: any) => {
    try {
      return JSON.parse(bill.items_json || '[]');
    } catch {
      return [];
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="text-center text-foreground-muted">
          <div className="w-8 h-8 border-2 border-gold border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p>Loading bills...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto animate-fade-in">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-display text-white">Guest Bills</h1>
          <p className="text-gray-400 mt-2">Invoice history and bill generation</p>
        </div>
        <div className="flex items-center gap-3">
          <a href="/admin" className="text-foreground hover:text-gold transition-colors flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Admin
          </a>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 text-red-400 p-4 rounded-xl mb-6 border border-red-500/20">
          {error}
        </div>
      )}

      {/* Selected Bill Detail */}
      {selectedBill && (
        <div className="glass-panel-heavy rounded-2xl p-6 border border-gold/30 mb-8">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-xl font-bold text-white">{selectedBill.guest_name}</h2>
              <p className="text-gray-400 text-sm mt-1">Room: {selectedBill.room_names?.join(', ')} • {selectedBill.id === 'live' ? 'Live Bill' : `Bill #${selectedBill.id.substring(0, 8).toUpperCase()}`}</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => generatePDF(selectedBill)}
                className="px-4 py-2 bg-gold text-black font-semibold rounded-lg hover:bg-gold-dark transition-colors text-sm"
              >
                Download PDF
              </button>
              <button
                onClick={() => setSelectedBill(null)}
                className="px-4 py-2 border border-surface text-foreground-muted rounded-lg hover:bg-surface transition-colors text-sm"
              >
                Close
              </button>
            </div>
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-surface">
                  <th className="text-left py-3 px-4 text-foreground-muted font-medium">Item</th>
                  <th className="text-left py-3 px-4 text-foreground-muted font-medium">Type</th>
                  <th className="text-center py-3 px-4 text-foreground-muted font-medium">Qty</th>
                  <th className="text-right py-3 px-4 text-foreground-muted font-medium">Price</th>
                  <th className="text-right py-3 px-4 text-foreground-muted font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {parsedItems(selectedBill).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-foreground-muted">No items recorded</td>
                  </tr>
                ) : (
                  parsedItems(selectedBill).map((item: any, idx: number) => (
                    <tr key={idx} className="border-b border-surface/50 hover:bg-surface/30 transition-colors">
                      <td className="py-3 px-4 text-white">{item.name}</td>
                      <td className="py-3 px-4 text-gray-400">{item.type || 'N/A'}</td>
                      <td className="py-3 px-4 text-center text-white">{item.quantity}</td>
                      <td className="py-3 px-4 text-right text-white">₹{(item.price || 0).toFixed(2)}</td>
                      <td className="py-3 px-4 text-right text-gold font-medium">₹{(item.total || 0).toFixed(2)}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gold/30">
                  <td colSpan={4} className="py-4 px-4 text-right text-white font-bold text-base">Grand Total</td>
                  <td className="py-4 px-4 text-right text-gold font-bold text-lg">₹{(selectedBill.amount || 0).toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Bills History List */}
      <h2 className="text-xl font-bold text-white mb-4">Bill History</h2>
      {bills.length === 0 ? (
        <div className="glass-panel-heavy rounded-2xl p-12 border border-surface text-center">
          <span className="text-4xl mb-4 block">🧾</span>
          <h3 className="text-xl font-display font-medium text-foreground mb-2">No Bills Yet</h3>
          <p className="text-foreground-muted max-w-sm mx-auto">Bills are generated automatically when a guest checks out, or you can generate one manually above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {bills.map((bill) => (
            <button
              key={bill.id}
              onClick={() => setSelectedBill(bill)}
              className="glass-panel-heavy rounded-2xl p-5 border border-surface hover:border-gold/40 transition-all text-left group"
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-bold text-white group-hover:text-gold transition-colors">{bill.guest_name}</h3>
                  <p className="text-xs text-foreground-muted">Room: {bill.room_names?.join(', ')}</p>
                </div>
                <span className="text-lg font-display font-bold text-gold">₹{(bill.amount || 0).toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-foreground-muted">
                <span>{new Date(bill.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                <span className="text-gold opacity-0 group-hover:opacity-100 transition-opacity">View →</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
