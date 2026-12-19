import Navbar from '@/components/Navbar'
import { authOptions } from '@/auth'
import { getServerSession } from 'next-auth'
import type { Metadata, Viewport } from 'next';
import React, { ReactNode } from 'react'

export const metadata: Metadata = {
  title: "Anshu Meet",
  description: "Your meetings, clearly together.",
};

export const viewport: Viewport = {
  themeColor: "#F4F4F2",
};

const HomeLayout = async ({children}: {children: ReactNode }) => {
  const session = await getServerSession(authOptions)
  if (!session?.user) return <>{children}</>

  return (
    <main className="min-h-dvh bg-[#F4F4F2]">
      <Navbar />
      <section className="mx-auto w-full max-w-[1180px] px-4 pb-8 pt-5 sm:px-7 sm:pt-7">
        {children}
      </section>
    </main>
  )
}

export default HomeLayout