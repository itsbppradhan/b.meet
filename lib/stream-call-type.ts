const configuredCallType = process.env.NEXT_PUBLIC_STREAM_CALL_TYPE?.trim();

export const STREAM_CALL_TYPE =
  configuredCallType && configuredCallType !== "default" ? configuredCallType : "strict";

export const assertSupportedStreamCallType = (callType: string) => {
  if (callType === "default") {
    throw new Error("Meetings using the default call type are no longer supported. Create a new meeting.");
  }
};
