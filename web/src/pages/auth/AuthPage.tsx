import type { ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DEMO_MESSAGE, useAuth } from '../../auth/authContext';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';

interface AuthPageProps {
  title: string;
  description?: string;
  /** Rendered only when sign-in is configured; receives the browser client. */
  children: (client: SupabaseClient) => ReactNode;
}

/** Common frame for the auth pages. In demo mode it shows the demo notice and nothing else. */
export function AuthPage({ title, description, children }: AuthPageProps) {
  const { client } = useAuth();
  return (
    <>
      <PageHeader title={title} description={client ? description : undefined} />
      {client ? (
        <section className="card section">{children(client)}</section>
      ) : (
        <EmptyState title={DEMO_MESSAGE} message="AeroTrack runs in demo mode with local synthetic data. Every page stays available without an account." />
      )}
    </>
  );
}
