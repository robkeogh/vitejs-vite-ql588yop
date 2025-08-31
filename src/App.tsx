import React, { useMemo, useState } from "react";

// ---- Helpers ----
const fmtInt = (n: number) => new Intl.NumberFormat().format(Math.round(n));
const fmt2 = (n: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n);
const fmtPct = (n: number) => `${(n * 100).toFixed(1)}%`;
const fmtMoney = (n: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(Math.round(n));

// Core calculation for one 30-day period (no side-effects)
function computePeriods({
  bdms,
  callsPerBDMPerDay,
  bizDaysPerPeriod,
  connectRate,
  setRate,
  meetingToDealRate,
  closeRate,
  acv,
  cycleBD,
  periods,
}: Inputs) {
  const dialsPerPeriod = bdms * callsPerBDMPerDay * bizDaysPerPeriod;
  const connectsPerPeriod = dialsPerPeriod * connectRate;
  const meetingsPerPeriod = connectsPerPeriod * setRate;
  const dealsPerPeriod = meetingsPerPeriod * meetingToDealRate;
  const openPipelinePerPeriod = dealsPerPeriod * acv;
  const weightedPerPeriod = openPipelinePerPeriod * closeRate;

  const delayPeriods = Math.ceil(cycleBD / bizDaysPerPeriod);

  const rows: Row[] = [];

  for (let i = 0; i < periods; i++) {
    const periodIndex = i + 1; // 1-based for display

    const period: Row = {
      periodIndex,
      periodDays: periodIndex * 30,
      dials: dialsPerPeriod,
      connects: connectsPerPeriod,
      meetings: meetingsPerPeriod,
      deals: dealsPerPeriod,
      openPipeline: openPipelinePerPeriod,
      weightedPipeline: weightedPerPeriod,
      closedWonCount: 0,
      closedWonValue: 0,
    };

    // Cohort closure: deals created in (i - delayPeriods + 1)
    const source = i - delayPeriods + 1; // zero-based index
    if (source >= 0) {
      period.closedWonCount = dealsPerPeriod * closeRate; // from source period
      period.closedWonValue = period.closedWonCount * acv;
    }

    rows.push(period);
  }

  // Cumulative rows for convenience
  const cumul = rows.map((_, i) => {
    const slice = rows.slice(0, i + 1);
    const sum = (k: keyof Row) => slice.reduce((acc, r) => acc + (r[k] as number), 0);
    return {
      periodIndex: rows[i].periodIndex,
      periodDays: rows[i].periodDays,
      dials: sum("dials"),
      connects: sum("connects"),
      meetings: sum("meetings"),
      deals: sum("deals"),
      openPipeline: sum("openPipeline"),
      weightedPipeline: sum("weightedPipeline"),
      closedWonCount: sum("closedWonCount"),
      closedWonValue: sum("closedWonValue"),
    } as Row;
  });

  return { rows, cumul, delayPeriods, dialsPerPeriod, connectsPerPeriod, meetingsPerPeriod };
}

export default function App() {
  const [inputs, setInputs] = useState<Inputs>({
    bdms: 6,
    callsPerBDMPerDay: 50,
    bizDaysPerPeriod: 20,
    connectRate: 0.20,
    setRate: 0.05,
    meetingToDealRate: 0.30,
    closeRate: 0.17,
    acv: 25000,
    cycleBD: 30,
    periods: 3,
  });
  const [showCumulative, setShowCumulative] = useState(true);

  const result = useMemo(() => computePeriods(inputs), [inputs]);

  const connectedPerBDMPerDay = inputs.callsPerBDMPerDay * inputs.connectRate; // derived
  const meetingsPerBDMPerDay = inputs.callsPerBDMPerDay * inputs.connectRate * inputs.setRate; // derived // derived
  const reqConnectFor1Mtg = 1 / (inputs.callsPerBDMPerDay * inputs.setRate); // fraction
  const reqSetFor1Mtg = 1 / (inputs.callsPerBDMPerDay * inputs.connectRate);

  const table = showCumulative ? result.cumul : result.rows;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-8">
        <header className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Cybertify Outbound Growth Model</h1>
          <div className="flex items-center gap-3">
            <label className="text-sm font-medium">View</label>
            <button
              onClick={() => setShowCumulative(false)}
              className={`px-3 py-1.5 text-sm rounded-xl border ${!showCumulative ? "bg-slate-900 text-white border-slate-900" : "bg-white"}`}
            >Per-period</button>
            <button
              onClick={() => setShowCumulative(true)}
              className={`px-3 py-1.5 text-sm rounded-xl border ${showCumulative ? "bg-slate-900 text-white border-slate-900" : "bg-white"}`}
            >Cumulative</button>
          </div>
        </header>

        {/* Inputs */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <Card title="Team & Activity">
            <NumberField label="# BDMs" value={inputs.bdms} min={1} max={50}
              onChange={(v)=> setInputs(s=>({...s, bdms: v}))} />
            <NumberField label="Calls per BDM per day" value={inputs.callsPerBDMPerDay} min={10} max={200} step={1}
              onChange={(v)=> setInputs(s=>({...s, callsPerBDMPerDay: v}))} />
            <NumberField label="Business days per 30" value={inputs.bizDaysPerPeriod} min={18} max={23} step={1}
              onChange={(v)=> setInputs(s=>({...s, bizDaysPerPeriod: v}))} />
          </Card>

          <Card title="Funnel Rates">
            <PercentField label="Connect rate" value={inputs.connectRate} onChange={(v)=> setInputs(s=>({...s, connectRate: v}))} />
            <PercentField label="Meeting set rate (of connects)" value={inputs.setRate} onChange={(v)=> setInputs(s=>({...s, setRate: v}))} />
            <PercentField label="Meeting → Deal creation" value={inputs.meetingToDealRate} onChange={(v)=> setInputs(s=>({...s, meetingToDealRate: v}))} />
            <PercentField label="Close rate (Deal → Won)" value={inputs.closeRate} onChange={(v)=> setInputs(s=>({...s, closeRate: v}))} />
          </Card>

          <Card title="Value & Cycle">
            <CurrencyField label="Average early deal (ACV)" value={inputs.acv} min={5000} max={500000} step={1000}
              onChange={(v)=> setInputs(s=>({...s, acv: v}))} />
            <NumberField label="Sales cycle (business days)" value={inputs.cycleBD} min={10} max={90} step={1}
              onChange={(v)=> setInputs(s=>({...s, cycleBD: v}))} />
            <NumberField label="# of periods (×30 days)" value={inputs.periods} min={1} max={12}
              onChange={(v)=> setInputs(s=>({...s, periods: v}))} />
          </Card>
        </section>

        {/* Derived badges */}
        <section className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Kpi title="Connected calls per BDM per day" value={connectedPerBDMPerDay < 3 ? connectedPerBDMPerDay.toFixed(2) : fmt2(connectedPerBDMPerDay)} subtitle="Derived: Calls × Connect%" />
          <Kpi title="Meetings per BDM per day" value={meetingsPerBDMPerDay < 3 ? meetingsPerBDMPerDay.toFixed(2) : fmt2(meetingsPerBDMPerDay)} subtitle="Derived: Calls × Connect% × Set%" />
          <Kpi title="Required Connect% to hit 1 mtg/BDM/day" value={reqConnectFor1Mtg <= 1 ? fmtPct(Math.min(Math.max(reqConnectFor1Mtg, 0), 1)) : ">100%"} subtitle={`@ ${inputs.callsPerBDMPerDay} calls & ${fmtPct(inputs.setRate)} set rate`} />
          <Kpi title="Required Set% to hit 1 mtg/BDM/day" value={reqSetFor1Mtg <= 1 ? fmtPct(Math.min(Math.max(reqSetFor1Mtg, 0), 1)) : ">100%"} subtitle={`@ ${inputs.callsPerBDMPerDay} calls & ${fmtPct(inputs.connectRate)} connect rate`} />
        </section>

        {/* Table */}
        <section className="overflow-x-auto">
          <div className="rounded-2xl border bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <Th>Period</Th>
                  <Th>Days</Th>
                  <Th>Dials</Th>
                  <Th>Connects</Th>
                  <Th>Meetings</Th>
                  <Th>Deals</Th>
                  <Th>Open pipeline</Th>
                  <Th>Weighted pipeline</Th>
                  <Th>Closed won (#)</Th>
                  <Th>Closed won (value)</Th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => (
                  <tr key={r.periodIndex} className="odd:bg-white even:bg-slate-50">
                    <Td>{r.periodIndex}</Td>
                    <Td>{r.periodDays}</Td>
                    <Td>{fmtInt(r.dials)}</Td>
                    <Td>{fmtInt(r.connects)}</Td>
                    <Td>{fmtInt(r.meetings)}</Td>
                    <Td>{fmtInt(r.deals)}</Td>
                    <Td>{fmtMoney(r.openPipeline)}</Td>
                    <Td>{fmtMoney(r.weightedPipeline)}</Td>
                    <Td>{fmt2(r.closedWonCount)}</Td>
                    <Td>{fmtMoney(r.closedWonValue)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 mt-2">Closure lag uses <strong>{result.delayPeriods}</strong> period(s) (ceil of cycle/business days per period). Deals from period <em>t</em> close in period <em>t + delay</em>.</p>
        </section>

        {/* Funnel preview for the current period */}
        <section className="mt-8 grid grid-cols-1 md:grid-cols-4 gap-4">
          <MiniFunnel label="Dials" value={result.dialsPerPeriod} color="bg-slate-900" />
          <MiniFunnel label="Connects" value={result.connectsPerPeriod} color="bg-slate-700" />
          <MiniFunnel label="Meetings" value={result.meetingsPerPeriod} color="bg-slate-500" />
          <MiniFunnel label="Deals" value={result.meetingsPerPeriod * inputs.meetingToDealRate} color="bg-slate-400" />
        </section>

        <footer className="mt-10 text-xs text-slate-500">
          <p>Tip: Toggle to <strong>Per-period</strong> to see each 30-day block; switch to <strong>Cumulative</strong> for 30/60/90 totals. Adjust rates in small steps (e.g., +1%) to see what it takes to hit <strong>1 meeting per BDM/day</strong>.</p>
        </footer>
      </div>
    </div>
  );
}

// ---- Types ----
type Inputs = {
  bdms: number;
  callsPerBDMPerDay: number;
  bizDaysPerPeriod: number;
  connectRate: number; // 0 - 1
  setRate: number; // 0 - 1 (of connects)
  meetingToDealRate: number; // 0 - 1
  closeRate: number; // 0 - 1
  acv: number; // $
  cycleBD: number; // business days
  periods: number; // number of 30-day blocks
};

type Row = {
  periodIndex: number;
  periodDays: number;
  dials: number;
  connects: number;
  meetings: number;
  deals: number;
  openPipeline: number;
  weightedPipeline: number;
  closedWonCount: number;
  closedWonValue: number;
};

// ---- UI bits ----
function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border shadow-sm p-4">
      <div className="mb-3">
        <h2 className="text-base font-semibold">{title}</h2>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="text-left px-3 py-2 text-xs uppercase tracking-wide">{children}</th>;
}
function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-3 py-2">{children}</td>;
}

function NumberField({ label, value, onChange, min = 0, max = 1000, step = 1 }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number; max?: number; step?: number;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <div className="flex items-center gap-3">
        <input type="range" min={min} max={max} step={step} value={value}
          onChange={(e)=> onChange(Number(e.target.value))}
          className="w-full" />
        <input type="number" min={min} max={max} step={step} value={value}
          onChange={(e)=> onChange(Number(e.target.value))}
          className="w-24 px-2 py-1 border rounded-lg" />
      </div>
    </div>
  );
}

function PercentField({ label, value, onChange }: { label: string; value: number; onChange: (v:number)=>void }) {
  // range 0..1 step 0.01
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label} <span className="text-slate-400">({fmtPct(value)})</span></label>
      <div className="flex items-center gap-3">
        <input type="range" min={0} max={1} step={0.01} value={value}
          onChange={(e)=> onChange(Number(e.target.value))}
          className="w-full" />
        <input type="number" min={0} max={1} step={0.01} value={value}
          onChange={(e)=> onChange(Number(e.target.value))}
          className="w-24 px-2 py-1 border rounded-lg" />
      </div>
    </div>
  );
}

function CurrencyField({ label, value, onChange, min = 0, max = 1000000, step = 1000 }: {
  label: string; value: number; onChange: (v:number)=>void; min?: number; max?: number; step?: number;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label} <span className="text-slate-400">({fmtMoney(value)})</span></label>
      <div className="flex items-center gap-3">
        <input type="range" min={min} max={max} step={step} value={value}
          onChange={(e)=> onChange(Number(e.target.value))}
          className="w-full" />
        <input type="number" min={min} max={max} step={step} value={value}
          onChange={(e)=> onChange(Number(e.target.value))}
          className="w-36 px-2 py-1 border rounded-lg" />
      </div>
    </div>
  );
}

function Kpi({ title, value, subtitle }: { title: string; value: string | number; subtitle?: string }) {
  return (
    <div className="bg-white rounded-2xl border shadow-sm p-4">
      <div className="text-xs text-slate-500 mb-1">{title}</div>
      <div className="text-2xl font-semibold">{typeof value === 'number' ? fmt2(value) : value}</div>
      {subtitle && <div className="text-xs text-slate-400 mt-1">{subtitle}</div>}
    </div>
  );
}

function MiniFunnel({ label, value, color }: { label: string; value: number; color: string }) {
  const width = Math.max(6, Math.min(100, Math.log10(Math.max(1, value)) * 20));
  return (
    <div className="bg-white rounded-2xl border shadow-sm p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-2 flex items-center gap-3">
        <div className={`h-3 ${color} rounded-full`} style={{ width: `${width}%` }} />
        <div className="text-sm font-medium">{fmtInt(value)}</div>
      </div>
    </div>
  );
}


