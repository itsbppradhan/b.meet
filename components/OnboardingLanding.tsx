"use client";

import Image from "next/image";
import { Button } from "@heroui/react";
import { signIn } from "next-auth/react";
import { ArrowUpRight, LockKeyhole } from "lucide-react";

const OnboardingLanding = () => {
  const signInWithAnshuId = () => {
    const requestedCallback = new URLSearchParams(window.location.search).get("callbackUrl");
    const callbackUrl =
      requestedCallback?.startsWith("/") &&
      !requestedCallback.startsWith("//") &&
      !requestedCallback.includes("\\")
        ? requestedCallback
        : "/";
    void signIn("keycloak", { callbackUrl });
  };

  return (
    <main className="min-h-dvh bg-[#141414] px-5 py-5 text-white sm:px-8 sm:py-7">
    <div className="mx-auto flex min-h-[calc(100dvh-2.5rem)] max-w-[1180px] flex-col sm:min-h-[calc(100dvh-3.5rem)]">
      <header className="flex items-center justify-between">
        <span className="font-sans text-[28px] font-semibold leading-none tracking-[-0.075em]">
          Anshu
        </span>
        <span className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/65">
          <LockKeyhole size={13} aria-hidden="true" />
          Private by design
        </span>
      </header>

      <section className="grid flex-1 items-center gap-8 py-12 md:grid-cols-[0.85fr_1.15fr] md:gap-16 md:py-16">
        <div className="max-w-[460px]">
          <p className="mb-4 text-sm text-white/50">Meet well. Stay connected.</p>
          <h1 className="text-[clamp(2.8rem,7vw,5.25rem)] font-medium leading-[0.98] tracking-[-0.065em]">
            A little closer,
            <br />
            wherever you are.
          </h1>
          <p className="mt-5 max-w-sm text-base leading-7 text-white/55">
            A calm space for conversations that matter.
          </p>
          <Button
            className="mt-8 h-14 w-full max-w-[360px] rounded-full bg-white px-6 text-base font-medium text-[#141414] transition-transform hover:scale-[1.01]"
            onPress={signInWithAnshuId}
          >
            Login with Anshu ID
            <ArrowUpRight size={18} aria-hidden="true" />
          </Button>
        </div>

        <div className="grid min-h-[320px] grid-cols-2 grid-rows-2 gap-3 sm:min-h-[460px] sm:gap-4">
          <div className="relative row-span-2 overflow-hidden rounded-[28px] bg-[#2A2A2A]">
            <Image
              src="/images/surface.jpg"
              alt=""
              fill
              priority
              sizes="(max-width: 768px) 50vw, 42vw"
              className="object-cover object-[72%_center] opacity-75"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/10" />
            <span className="absolute bottom-4 left-4 rounded-full border border-white/15 bg-black/35 px-3 py-2 text-xs text-white/90 backdrop-blur-md">
              A clearer kind of connection
            </span>
          </div>
          <div className="flex flex-col justify-between rounded-[28px] bg-[#DCE5E1] p-4 text-[#141414] sm:p-6">
            <span className="text-xs text-black/55">A place for your people</span>
            <div className="flex items-center">
              {["avatar-1.jpeg", "avatar-2.jpeg", "avatar-3.png"].map((avatar, index) => (
                <Image
                  key={avatar}
                  src={`/images/${avatar}`}
                  alt=""
                  width={42}
                  height={42}
                  className={`size-9 rounded-full border-2 border-[#DCE5E1] object-cover sm:size-11 ${index ? "-ml-2" : ""}`}
                />
              ))}
              <span className="-ml-2 flex size-9 items-center justify-center rounded-full border-2 border-[#DCE5E1] bg-white text-xs font-medium sm:size-11">
                +5
              </span>
            </div>
          </div>
          <div className="flex items-end rounded-[28px] bg-[#242424] p-4 sm:p-6">
            <p className="max-w-[230px] text-sm leading-6 text-white/65 sm:text-base">
              Your meetings, thoughtfully together.
            </p>
          </div>
        </div>
      </section>

      <footer className="flex items-center justify-between border-t border-white/10 pt-4 text-[11px] text-white/35">
        <span>Anshu Meet</span>
        <span>Simple, secure conversations</span>
      </footer>
    </div>
    </main>
  );
};

export default OnboardingLanding;
