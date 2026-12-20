'use client';
import { use } from 'react';
import OrgPage from '@/components/OrgPage';

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return <OrgPage slug={slug} expect="alt_sektor" />;
}
