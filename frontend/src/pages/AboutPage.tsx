import { Cpu, Database, Globe2, ShieldCheck } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';

export function AboutPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="About CensusLens"
        description="Census Data Analysis (Population and Literacy) Using Hadoop-Streaming MapReduce."
        breadcrumbs={[{ label: 'About Project' }]}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="cl-card p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Cpu className="h-4 w-4 text-teal-600" />
            MapReduce Processing Engine
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            CensusLens executes modular Python Mapper and Reducer scripts compatible with Apache
            Hadoop Streaming (`population_mapper.py`, `literacy_mapper.py`, `gender_gap_mapper.py`,
            and `rural_urban_mapper.py`). Each job reads CSV streams via stdin, shuffles and sorts
            intermediate key-value pairs by administrative key, and persists real execution logs and
            reduced JSON outputs.
          </p>
        </section>

        <section className="cl-card p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <ShieldCheck className="h-4 w-4 text-teal-600" />
            Official Census Literacy Formula
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            All literacy rates strictly follow the Census of India Effective Literacy Rate
            methodology: <strong>(Literates Aged 7+ / Population Aged 7+) &times; 100</strong>,
            excluding the 0–6 age child population from the denominator.
          </p>
        </section>

        <section className="cl-card p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Database className="h-4 w-4 text-teal-600" />
            Data Integrity &amp; Localization
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Every metric displayed in CensusLens is queried from processed SQLite records and
            MapReduce outputs. Population figures follow Indian numbering conventions (`en-IN` Lakhs
            and Crores), percentages are formatted to two decimal places, and timestamps render in
            `Asia/Kolkata` (IST).
          </p>
        </section>

        <section className="cl-card p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Globe2 className="h-4 w-4 text-teal-600" />
            Interactive Geographical Visualization
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Built with React, TypeScript, Tailwind CSS, Recharts, React Leaflet, and FastAPI,
            providing state-level GeoJSON choropleth exploration with district-level drill-down.
          </p>
        </section>
      </div>
    </div>
  );
}
