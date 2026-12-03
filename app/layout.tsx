import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Deteksi Dini Pencurian Motor — SSD-MobileNetV3',
  description:
    'Sistem deteksi dini pencurian sepeda motor real-time berbasis Next.js, SSD-MobileNetV3 TFLite, dua zona pengawasan, alarm lokal, dan notifikasi Telegram.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full bg-slate-950 text-slate-100 flex flex-col">
        {children}
      </body>
    </html>
  );
}
