'use client';
import { useCall, useCallStateHooks } from '@stream-io/video-react-sdk'
import React, { useState } from 'react'
import { Button } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';

const EndCallButton = () => {
  const call = useCall();
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState('');
  const [isEnding, setIsEnding] = useState(false);
  const { toast } = useToast();

  const {useLocalParticipant} = useCallStateHooks();
  const localParticipant = useLocalParticipant();
  
  const isMeetingOwner = localParticipant && call?.state.createdBy && localParticipant.userId === call.state.createdBy.id;

  if(!isMeetingOwner) return null;
  
  const endCall = async () => {
    setIsEnding(true);
    setErrorMessage('');
    try {
      await call.endCall();
      router.push('/');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not end the meeting.';
      setErrorMessage(message);
      toast({ title: 'Could not end the meeting', description: message });
      setIsEnding(false);
    }
  };

  return (
    <>
      <Button
        className="h-11 rounded-full bg-[#D16658] px-4 text-xs font-medium text-white"
        isDisabled={isEnding}
        isLoading={isEnding}
        onPress={endCall}
      >
        End for everyone
      </Button>
      {errorMessage && <span role="alert" className="sr-only">{errorMessage}</span>}
    </>
  );
}

export default EndCallButton