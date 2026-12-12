/**
 * Suggested business questions per agent, written against each agent's expertise and the AeroTrack research
 * (docs/01–13) and requirements. Agents without an entry fall back to generic questions built from their role.
 */
export const SUGGESTED_QUESTIONS: Record<string, string[]> = {
  orchestrator: [
    'Plan version 2 of AeroTrack: which agents do you need, in what order, and what can run in parallel?',
    'Our repair turnaround times keep slipping. Coordinate the team to find the causes and propose fixes.',
    'Review the v1 test, security and domain reports and give me a release-readiness summary.',
  ],
  'product-manager': [
    'Which three v2 features would deliver the most value to an airline materials team, and why?',
    'Write user stories with acceptance criteria for partial receipts on purchase orders.',
    'Which KPIs should define success for the v2 release?',
  ],
  'aviation-domain-expert': [
    'Which documents should a buyer expect with a used serviceable rotable, and what is AeroTrack allowed to say about them?',
    'Explain the difference between an FAA Form 8130-3 and an EASA Form 1 for our users.',
    'What warning signs of suspected unapproved parts should the app help users notice?',
  ],
  'business-analyst': [
    'Model the exchange-order workflow with core returns as a state transition table.',
    'Which business rules are needed to support partial receipts on purchase orders?',
    'Write Gherkin acceptance criteria for the customs-hold alert.',
  ],
  'procurement-specialist': [
    'How should an AOG buyer compare three quotes with different conditions, certificates and Incoterms?',
    'What makes a supplier scorecard fair when promised dates are revised?',
    'Which search filters do buyers need most on the purchase-order list?',
  ],
  'mro-specialist': [
    'Why does total repair turnaround differ from shop turnaround, and how should we report both?',
    'When should a component be declared beyond economical repair?',
    'What data should we capture to detect repeat removals that fall under warranty?',
  ],
  'logistics-trade-specialist': [
    'What causes customs holds on aircraft parts sent abroad for repair, and how can we prevent them?',
    'Which Incoterms should we prefer for AOG purchases from overseas distributors?',
    'What should the shipment checklist record for an outbound repair-and-return shipment?',
  ],
  'software-architect': [
    'How would we add a Supabase backend in v2 without rewriting the pages?',
    'What is the recommended architecture for running a small language model in the browser for this console?',
    'Which architectural risks should we address before multi-user support?',
  ],
  'ux-ui-designer': [
    'How can we make the AOG workflow faster for a buyer at 3 a.m.?',
    'Propose a mobile card layout for the purchase-order table.',
    'Review the Agent Console for accessibility and suggest improvements.',
  ],
  'data-modeler': [
    'What schema changes does partial receiving on purchase-order lines require?',
    'Map the v1 localStorage model to Postgres tables for a Supabase backend.',
    'Which timestamps do we still miss to compute every KPI in docs/07?',
  ],
  'frontend-developer': [
    'How should we split the 893 kB JavaScript bundle by route?',
    'What is needed to add a card view for tables on small screens?',
    'How would you integrate a Web Worker for local AI inference without blocking the UI?',
  ],
  'backend-developer': [
    'How should the repository layer change to support a Supabase adapter?',
    'Which business rules need server-side enforcement once we add multiple users?',
    'Design the API for partial receipts on purchase orders.',
  ],
  'analytics-dashboard-developer': [
    'Which supplier performance KPIs are missing from the dashboard?',
    'How should we show repair turnaround trends by vendor over 12 months?',
    'How can we explain the supplier score formula clearly to buyers?',
  ],
  'qa-tester': [
    'Which areas of v1 have the weakest test coverage, and what should we test next?',
    'Write a test plan for cross-browser checks in Firefox and Safari.',
    'How should we test a local in-browser AI model for quality and safety?',
  ],
  'security-reviewer': [
    'What changes to the content security policy would local in-browser AI inference require?',
    'What are the main security risks of adding user accounts with Supabase?',
    'Review the risks of downloading a multi-gigabyte model file into the browser.',
  ],
  'devops-engineer': [
    'How do we verify the security headers after deploying to Netlify?',
    'Should large model files be hosted on Netlify or loaded from Hugging Face?',
    'Add the Playwright end-to-end tests to the CI pipeline.',
  ],
  'api-integration-engineer': [
    'How should we convert multi-currency quotes to USD with Frankfurter and label the rate date?',
    'Which supplier countries in the seed data need Nager.Date holiday checks, and how do we cache them?',
    'What should the app show when an external API is offline or rate-limited?',
  ],
  'supabase-auth-engineer': [
    'How should the user_roles table and RLS policies stop users from changing their own role?',
    'Walk through Google sign-in with a safe redirect after the code exchange.',
    'Which Supabase keys are public and which must stay server-side?',
  ],
  'pwa-mobile-engineer': [
    'What must the web app manifest contain for AeroTrack to be installable?',
    'Which requests must never be cached by the service worker?',
    'How should the offline fallback page behave on a phone?',
  ],
  'agent-console-engineer': [
    'How can Gemma 4 propose code changes safely without writing raw diffs?',
    'Describe the path from an approved proposal to a pull request and a Netlify redeploy.',
    'What are the limits of a 2B-parameter local model for code proposals?',
  ],
  'liquid-glass-ui-designer': [
    'Where should Liquid Glass be used in AeroTrack, and where never?',
    'How do we keep glass surfaces readable with reduced transparency and increased contrast?',
    'Propose a glass navigation bar for the mobile PWA.',
  ],
  'knowledge-librarian': [
    'Which knowledge folders are still empty, and which existing documents should be filed in them?',
    'Check the docs folder for broken internal links.',
    'Which new terms from v1 should be added to the glossary?',
  ],
  'meta-agent': [
    'Do we need a technical-writer agent for user help pages? Propose its configuration.',
    'Which agent prompts should be improved based on the v1 execution log?',
    'Review the skills matrix for overlaps and gaps.',
  ],
};

export function suggestedQuestionsFor(agentId: string, role: string): string[] {
  return (
    SUGGESTED_QUESTIONS[agentId] ?? [
      `What should the ${role} focus on first for AeroTrack v2?`,
      `Which risks does the ${role} see in the current version?`,
    ]
  );
}
