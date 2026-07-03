declare module '@garmin/fitsdk' {
  export const Profile: {
    MesgNum: Record<string, number>
    types?: Record<string, Record<string, string>>
  }

  export class Stream {
    static fromByteArray(bytes: Uint8Array): Stream
    static fromBuffer(buffer: Uint8Array): Stream
  }

  export class Decoder {
    constructor(stream: Stream)
    isFIT(): boolean
    checkIntegrity(): boolean
    read(options?: Record<string, unknown>): {
      messages: Record<string, unknown[]> & Record<string, unknown>
      errors: unknown[]
    }
  }

  export class Encoder {
    writeMesg(mesg: Record<string, unknown>): void
    close(): Uint8Array
  }
}
