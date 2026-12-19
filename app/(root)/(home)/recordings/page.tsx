import CallList from '@/components/CallList'
import React from 'react'

const Recordings = () => {
  return (
    <section className="mx-auto flex w-full max-w-[760px] flex-col gap-5">
      <h1 className="text-3xl font-medium tracking-tight text-[#141414] sm:text-4xl">
        Recordings
      </h1>
      <CallList type="recordings" />
    </section>
  )
}

export default Recordings