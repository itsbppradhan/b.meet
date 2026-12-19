"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { StreamClient } from "@stream-io/node-sdk"

const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
const apiSecret = process.env.STREAM_SECRET_KEY;

export const tokenProvider = async () => {
  const session = await getServerSession(authOptions);
  const user = session?.user;

  if(!user) throw new Error('User is not logged in');
  if(!apiKey) throw new Error('No Api key');
  if(!apiSecret) throw new Error('No Api Secret');

  const client = new StreamClient(apiKey, apiSecret);

  const exp = Math.round(new Date().getTime() / 1000) + 60 * 60;

  const issued = Math.floor(Date.now() / 1000) - 60;

  const token = client.createToken(user.id, exp, issued)

  return token;
  
}