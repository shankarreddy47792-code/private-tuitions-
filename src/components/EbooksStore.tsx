import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Download, Search, ShoppingBag } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { EbookItem } from '../types/marketplace.ts';
import { CheckoutModal } from './CheckoutModal.tsx';

interface EbooksStoreProps {
  onOpenAuth: () => void;
}

const EBOOK_CATEGORIES = ['All', 'Self-Improvement', 'Skills', 'Business', 'Health', 'Learning'];

export const EbooksStore: React.FC<EbooksStoreProps> = ({ onOpenAuth }) => {
  const { user, ownedEbookIds, formatPrice, token } = useApp();
  const [ebooks, setEbooks] = useState<EbookItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'store' | 'library'>('store');
  const [checkoutBook, setCheckoutBook] = useState<EbookItem | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/ebooks')
      .then((r) => r.json())
      .then((d) => setEbooks(d.ebooks || []))
      .finally(() => setLoading(false));
  }, []);

  const filteredBooks = useMemo(() => {
    return ebooks.filter((b) => {
      if (viewMode === 'library' && !ownedEbookIds.includes(b.id)) return false;
      const matchCat = selectedCategory === 'All' || b.category === selectedCategory;
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [ebooks, viewMode, ownedEbookIds, selectedCategory, search]);

  const handleBuyClick = (book: EbookItem) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    setCheckoutBook(book);
  };

  const handleDownloadPdf = async (book: EbookItem) => {
    if (!token) {
      onOpenAuth();
      return;
    }
    setDownloadingId(book.id);
    try {
      const resp = await fetch(`/api/ebooks/${book.id}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        throw new Error('Unable to download PDF.');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${book.slug}-licensed.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900">
            Curated Ebooks &amp; Skill Handbooks
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            20 specialized guides across self-improvement, trades, business, health, and learning.
            Instant watermarked PDF delivery.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setViewMode('store')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              viewMode === 'store' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            All Titles ({ebooks.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('library')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              viewMode === 'library' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            My Library ({ownedEbookIds.length})
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {EBOOK_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title or author..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filteredBooks.length === 0 ? (
        <div className="mt-10 bg-white border border-slate-200 rounded-xl p-10 text-center">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-900 mt-3">
            {viewMode === 'library'
              ? 'Your purchased ebook library is empty.'
              : 'No ebooks matched your filter.'}
          </p>
          {viewMode === 'library' && (
            <button
              type="button"
              onClick={() => setViewMode('store')}
              className="mt-4 px-4 py-2 bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              Explore 20 Curated Ebooks
            </button>
          )}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredBooks.map((book, index) => {
            const owned = ownedEbookIds.includes(book.id);
            const price = formatPrice(book.priceInr);
            return (
              <article
                key={book.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
              >
                <div>
                  {/* Bespoke Editorial Typographic Cover */}
                  <div
                    className="aspect-[4/3] p-5 flex flex-col justify-between text-white relative overflow-hidden"
                    style={{ backgroundColor: book.accentColor || '#1E3A8A' }}
                  >
                    <div className="flex items-center justify-between text-[11px] opacity-80">
                      <span>{book.category}</span>
                      <span className="font-mono">No. {String(index + 1).padStart(2, '0')}</span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold leading-snug line-clamp-3">
                        {book.title}
                      </h3>
                      <p className="text-xs opacity-85 mt-1.5">{book.author}</p>
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{book.pages} pages · Watermarked PDF</span>
                      {owned && (
                        <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Owned
                        </span>
                      )}
                    </div>
                    <p className="mt-2.5 text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {book.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                      {price.local}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">{price.inr}</p>
                  </div>

                  {owned ? (
                    <button
                      type="button"
                      disabled={downloadingId === book.id}
                      onClick={() => handleDownloadPdf(book)}
                      className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingId === book.id ? 'Preparing...' : 'Download PDF'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBuyClick(book)}
                      className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Buy Now</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <CheckoutModal
        open={Boolean(checkoutBook)}
        onClose={() => setCheckoutBook(null)}
        purpose="ebook_purchase"
        title={checkoutBook ? `Ebook: ${checkoutBook.title}` : ''}
        amountInr={checkoutBook?.priceInr || 499}
        referenceId={checkoutBook ? String(checkoutBook.id) : undefined}
        onSuccess={() => {
          setViewMode('library');
        }}
      />
    </main>
  );
};
