import { DISCLAIMER_TEXT } from '../domain/labels';
import type { ReactNode } from 'react';
import { ExternalLink } from '../components/ExternalLink';
import { PageHeader } from '../components/PageHeader';

interface Resource {
  title: string;
  description: string;
  href: string;
}

const REPO = 'https://github.com/elifbguneyli/AeroTrack';
const DOCS_TREE = `${REPO}/tree/main/docs`;

const LIBRARIES: Resource[] = [
  { title: 'React', description: 'UI library used for all screens and components.', href: 'https://react.dev' },
  { title: 'React Router', description: 'Client-side routing and layout routes.', href: 'https://reactrouter.com' },
  { title: 'Vite', description: 'Dev server and production build tool.', href: 'https://vite.dev' },
  { title: 'TypeScript', description: 'Typed JavaScript used across the app.', href: 'https://www.typescriptlang.org/docs/' },
  { title: 'Recharts', description: 'Charting library for dashboard visualisations.', href: 'https://recharts.github.io' },
  { title: 'Lucide', description: 'Icon set used in navigation and controls.', href: 'https://lucide.dev' },
  { title: 'Vitest', description: 'Unit and component test runner.', href: 'https://vitest.dev' },
  { title: 'Testing Library', description: 'Accessible, user-centred component testing utilities.', href: 'https://testing-library.com/docs/react-testing-library/intro/' },
  { title: 'ESLint', description: 'Linting, including accessibility rules.', href: 'https://eslint.org/docs/latest/' },
  { title: 'Netlify docs', description: 'Static hosting and deployment of the demo.', href: 'https://docs.netlify.com' },
  { title: 'LiteRT-LM Web API', description: 'Google AI Edge runtime that runs Gemma 4 E2B in the browser on WebGPU (AI Experts).', href: 'https://developers.google.com/edge/litert-lm/js' },
  { title: 'Transformers.js', description: 'Runs the small fallback model in a Web Worker on WebGPU or CPU (AI Experts).', href: 'https://huggingface.co/docs/transformers.js/en/index' },
];

// URLs copied from docs/13-sources.md.
const SOURCES: Resource[] = [
  { title: 'FAA AC 20-62E', description: 'Eligibility, quality and identification of aeronautical replacement parts.', href: 'https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentid/780198' },
  { title: 'FAA Order 8130.21J', description: 'Completion of FAA Form 8130-3 under Part 21.', href: 'https://www.faa.gov/regulations_policies/orders_notices/index.cfm/go/document.information/documentID/1044438' },
  { title: 'FAA AC 21-29D', description: 'Detecting and reporting suspected unapproved parts.', href: 'https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentID/1029789' },
  { title: 'FAA AC 00-56B', description: 'Voluntary industry distributor accreditation program.', href: 'https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentID/1027607' },
  { title: 'EASA Regulation (EU) No 1321/2014', description: 'Continuing airworthiness requirements and approvals.', href: 'https://www.easa.europa.eu/en/document-library/regulations/commission-regulation-eu-no-13212014' },
  { title: 'ICC Incoterms rules', description: 'Standard trade terms used for quotes and shipments.', href: 'https://iccwbo.org/business-solutions/incoterms-rules/' },
  { title: 'IATA dangerous goods by air', description: 'Overview of transporting dangerous goods by air.', href: 'https://www.iata.org/en/publications/newsletters/iata-knowledge-hub/what-you-need-to-know-about-the-transport-of-dangerous-goods-by-air/' },
  { title: 'ATA Spec 2000', description: 'Industry e-business standard for materiel management.', href: 'https://ataebiz.org/spec-2000/' },
];

const PROJECT: Resource[] = [
  { title: 'GitHub repository', description: 'Source code, issues and history of AeroTrack.', href: REPO },
  { title: 'Research documentation', description: 'All research, requirements and design documents in the docs folder.', href: DOCS_TREE },
];

const RESEARCH_DOCS = [
  '01 Aviation procurement processes and workflows',
  '02 Spare parts management, identification and traceability',
  '03 Maintenance, repair and overhaul (MRO) workflows',
  '04 International shipping, logistics and customs',
  '05 Supplier management, purchase orders and quotations',
  '06 Regulatory requirements and documentation',
  '07 Operational KPIs',
  '08 Business problems, risks and bottlenecks',
  '09 Existing solutions, standards and best practices',
  '10 Functional requirements and MVP scope',
  '11 End-to-end workflow example (synthetic)',
  '12 Glossary',
  '13 Consolidated sources',
];

// Local in-browser AI used by the AI Experts console (docs/local-ai-architecture.md).
const LOCAL_AI: Resource[] = [
  { title: 'Gemma 4 model overview', description: 'Gemma 4 sizes, context windows and memory requirements.', href: 'https://gemma.ai/models/gemma-4/' },
  { title: 'Gemma 4 E2B web model (LiteRT-LM)', description: 'Primary local model: files, web benchmark, size and Apache-2.0 licence.', href: 'https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm' },
  { title: 'Qwen2.5-0.5B-Instruct (ONNX)', description: 'Small fallback model for devices without WebGPU (Apache-2.0).', href: 'https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct' },
  { title: 'Transformers.js WebGPU guide', description: 'Running ONNX models in the browser on WebGPU.', href: 'https://huggingface.co/docs/transformers.js/en/guides/webgpu' },
  { title: 'WebLLM', description: 'Evaluated alternative in-browser engine (not used).', href: 'https://github.com/mlc-ai/web-llm' },
  { title: 'WebGPU browser support', description: 'Current WebGPU support by browser and platform.', href: 'https://caniuse.com/webgpu' },
];

// Assignment 2 sources (URLs from docs/research/a2-*.md).
const A2_SOURCES: Resource[] = [
  { title: 'Frankfurter', description: 'Free exchange-rate API used for currency conversion.', href: 'https://frankfurter.dev/' },
  { title: 'Supabase Auth docs', description: 'Email and password sign-in and roles.', href: 'https://supabase.com/docs/guides/auth/passwords' },
  { title: 'Netlify Functions docs', description: 'Server-side functions that run with the site.', href: 'https://docs.netlify.com/build/functions/get-started/' },
  { title: 'vite-plugin-pwa guide', description: 'Service worker and manifest generation for the PWA.', href: 'https://vite-pwa-org.netlify.app/guide/' },
  { title: 'web.dev web app manifest', description: 'Web app manifest basics for installable apps.', href: 'https://web.dev/learn/pwa/web-app-manifest' },
  { title: 'GitHub REST API: pull requests', description: 'Used to open pull requests for approved changes.', href: 'https://docs.github.com/en/rest/pulls/pulls' },
  { title: 'LiteRT-LM Web API (Gemma)', description: 'Runs the local Gemma model in the browser.', href: 'https://developers.google.com/edge/litert-lm/js' },
];

const ASSIGNMENT: Resource[] = [
  { title: 'Assignment guide', description: 'The brief and guidance for this educational project.', href: 'https://claude.ai/artifact/NTCut33EUofio3qY7ZNCXQ' },
];

function ResourceCard({ item }: { item: Resource }) {
  return (
    <li className="card resource-card">
      <h3>{item.title}</h3>
      <p>{item.description}</p>
      <ExternalLink href={item.href}>Official link</ExternalLink>
    </li>
  );
}

function Section({ id, title, items, children }: { id: string; title: string; items: Resource[]; children?: ReactNode }) {
  return (
    <section className="resource-section" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul className="card-grid plain-list">
        {items.map((item) => <ResourceCard key={item.href} item={item} />)}
        {children}
      </ul>
    </section>
  );
}

export default function ResourcesPage() {
  return (
    <>
      <PageHeader title="Resources" description="Documentation, research sources and project links used to build AeroTrack." />
      <p className="muted resources-intro">
        {DISCLAIMER_TEXT} Regulatory sources below are for study; confirm requirements with the authority.
      </p>
      <Section id="res-libraries" title="Libraries" items={LIBRARIES} />
      <Section id="res-sources" title="Research sources" items={SOURCES} />
      <Section id="res-project" title="Project" items={PROJECT}>
        <li className="card resource-card">
          <h3>In-repo research documents</h3>
          <ul>
            {RESEARCH_DOCS.map((t) => (
              <li key={t}><ExternalLink href={DOCS_TREE} hideIcon>{t}</ExternalLink></li>
            ))}
          </ul>
        </li>
      </Section>
      <Section id="res-local-ai" title="Local AI models and research" items={LOCAL_AI} />
      <Section id="res-a2" title="Assignment 2 sources" items={A2_SOURCES} />
      <Section id="res-assignment" title="Assignment guide" items={ASSIGNMENT} />
    </>
  );
}
