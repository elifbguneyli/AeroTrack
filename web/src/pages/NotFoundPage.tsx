import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export default function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <EmptyState
        title="This page does not exist"
        message="Check the address or go back to the dashboard."
        action={<Link className="btn btn-primary" to="/">Go to Dashboard</Link>}
      />
    </>
  );
}
