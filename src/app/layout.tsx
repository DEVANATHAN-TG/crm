import type { Metadata } from 'next';
import './globals.css';
import { StoreProvider } from '@/store/StoreProvider';

export const metadata: Metadata = {
  title: 'Enterprise CRM | Multi-Tenant IT Solutions Platform',
  description: 'Multi-tenant Customer Relationship Management System (Rev. 4)',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="font-sans bg-slate-50 text-slate-900 antialiased"
      >
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
