import React, { useEffect, useState } from 'react';
import './App.css';

interface HealthData {
  health: {
    license_no: string;
    status: string;
    rating: string;
  };
  reviews: {
    sentiment: string;
    review_count: number;
    platform: string;
  };
  data_source?: string;
}

interface TabResult {
  licenseNo: string;
  data: HealthData | null;
  error: string | null;
  ts: number;
}

const App: React.FC = () => {
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let storageKey: string | null = null;

    const apply = (result?: TabResult) => {
      if (!result) {
        setData(null);
        setError(null);
      } else if (result.error) {
        setError(result.error);
        setData(null);
      } else {
        setData(result.data);
        setError(null);
      }
      setLoading(false);
    };

    const onChanged = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area === 'local' && storageKey && changes[storageKey]) {
        apply(changes[storageKey].newValue as TabResult | undefined);
      }
    };

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      if (tabId === undefined) {
        apply(undefined);
        return;
      }
      storageKey = `result_${tabId}`;
      chrome.storage.onChanged.addListener(onChanged);
      chrome.storage.local.get([`result_${tabId}`], (stored) => {
        apply(stored[`result_${tabId}`] as TabResult | undefined);
      });
    });

    return () => {
      if (typeof chrome !== 'undefined') {
        chrome.storage.onChanged.removeListener(onChanged);
      }
    };
  }, []);

  if (loading) {
    return (
      <div className="w-80 h-96 p-6 bg-gradient-to-br from-slate-900 to-indigo-950 text-white flex flex-col justify-center items-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4 shadow-[0_0_15px_rgba(99,102,241,0.5)]"></div>
        <p className="animate-pulse text-indigo-200 font-medium tracking-wide">Initializing Data Stream...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-80 p-6 bg-gradient-to-br from-slate-900 to-rose-950 text-white shadow-2xl border border-rose-900/50 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-rose-500 to-red-600"></div>
        <h2 className="text-xl font-bold mb-2 flex items-center gap-2">
           <span className="text-rose-500 text-2xl">⚠️</span> Connection Failed
        </h2>
        <p className="mt-2 text-rose-200/80 text-sm leading-relaxed">{error}</p>
        <p className="mt-4 text-xs text-rose-300/50">Ensure the FastAPI backend is running.</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="w-80 p-6 bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-2xl border border-slate-700/50 rounded-lg">
        <h2 className="text-xl font-bold border-b border-slate-700/50 pb-3 bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400">Hygiene Scanner</h2>
        <p className="mt-6 text-slate-400 text-sm leading-relaxed text-center">No active restaurant data identified on this page.</p>
        <div className="mt-8 flex justify-center opacity-30">
          <svg className="w-16 h-16 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
      </div>
    );
  }

  const parsed = parseFloat(data.health.rating);
  const score = Number.isFinite(parsed) ? parsed : 0;
  const isGood = score >= 4.0;
  const isAverage = score >= 3.0 && score < 4.0;
  const isSimulated = data.data_source === 'simulated';

  const scoreColor = isGood ? 'text-emerald-400' : isAverage ? 'text-amber-400' : 'text-rose-400';
  const scoreBg = isGood ? 'bg-emerald-500/10 border-emerald-500/20' : isAverage ? 'bg-amber-500/10 border-amber-500/20' : 'bg-rose-500/10 border-rose-500/20';
  const glowEffect = isGood ? 'shadow-[0_0_20px_rgba(52,211,153,0.15)]' : isAverage ? 'shadow-[0_0_20px_rgba(251,191,36,0.15)]' : 'shadow-[0_0_20px_rgba(244,63,94,0.15)]';

  return (
    <div className="w-80 p-5 bg-gradient-to-br from-slate-900 to-slate-950 text-white shadow-2xl relative overflow-hidden font-sans">
      <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r ${isGood ? 'from-emerald-400 to-teal-500' : isAverage ? 'from-amber-400 to-orange-500' : 'from-rose-400 to-red-500'}`}></div>
      <div className={`absolute -top-20 -right-20 w-40 h-40 rounded-full blur-[60px] opacity-20 ${isGood ? 'bg-emerald-500' : isAverage ? 'bg-amber-500' : 'bg-rose-500'} pointer-events-none`}></div>

      <header className="flex justify-between items-center pb-4 mb-4 border-b border-slate-800/60 relative z-10">
        <h2 className="text-lg font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">Technical Audit</h2>
        <span className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider backdrop-blur-md ${data.health.status === 'Active' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'}`}>
          {data.health.status}
        </span>
      </header>

      {isSimulated && (
        <div className="mb-4 -mt-1 flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-amber-300/80 bg-amber-500/10 border border-amber-500/20 rounded-md px-2 py-1 relative z-10">
          <span className="flex h-1.5 w-1.5 rounded-full bg-amber-400"></span>
          Demo data — not a real hygiene rating
        </div>
      )}

      <section className="space-y-4 relative z-10">
        <div className="group">
          <label className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold mb-1 block group-hover:text-slate-400 transition-colors">FSSAI Identifier</label>
          <div className="bg-slate-800/40 p-2.5 rounded-md border border-slate-700/50 font-mono text-sm tracking-widest text-slate-200">
            {data.health.license_no}
          </div>
        </div>

        <div className={`p-4 rounded-xl border backdrop-blur-sm transition-all duration-300 hover:scale-[1.02] cursor-default ${scoreBg} ${glowEffect}`}>
          <label className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold mb-2 block opacity-80">Hygiene Score</label>
          <div className="flex items-baseline gap-2">
            <span className={`text-4xl font-black tracking-tighter ${scoreColor} drop-shadow-md`}>{data.health.rating}</span>
            <span className="text-slate-400 text-sm font-medium">/ 5.0</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full mt-3 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-1000 ease-out ${isGood ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : isAverage ? 'bg-gradient-to-r from-amber-500 to-orange-400' : 'bg-gradient-to-r from-rose-500 to-red-500'}`}
              style={{ width: `${(score / 5) * 100}%` }}
            ></div>
          </div>
        </div>

        <div className="p-3 bg-slate-800/30 rounded-lg border border-slate-700/30">
          <label className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold block mb-2">Sentiment Analysis</label>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-200">{data.reviews.sentiment}</span>
              <span className={`flex h-2 w-2 rounded-full ${(data.reviews.sentiment === 'Positive' || data.reviews.sentiment === 'Excellent') ? 'bg-emerald-500' : data.reviews.sentiment === 'Mixed' ? 'bg-amber-500' : 'bg-rose-500'}`}></span>
            </div>
            <span className="text-xs font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded-md">{data.reviews.review_count} samples</span>
          </div>
          <p className="text-[9px] text-slate-500 mt-2 uppercase tracking-wider flex items-center gap-1">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Source: {data.reviews.platform}
          </p>
        </div>
      </section>

      <footer className="mt-5 pt-4 border-t border-slate-800/60 text-center relative z-10">
        <button
          onClick={() => window.open('https://foscos.fssai.gov.in/')}
          className="group relative inline-flex items-center justify-center px-4 py-1.5 text-[11px] font-medium text-white transition-all duration-200 bg-slate-800 border border-slate-700 rounded-full hover:bg-slate-700 hover:border-slate-600 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-900 focus:ring-slate-700"
        >
          Verify via FoSCoS Portal
          <svg className="w-3 h-3 ml-1.5 text-slate-400 group-hover:text-white transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
        </button>
      </footer>
    </div>
  );
};

export default App;
