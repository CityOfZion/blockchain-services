declare global {
  namespace NodeJS {
    interface ProcessEnv {
      TEST_COZ_API_KEY: string
      TEST_MNEMONIC: string
      TEST_STELLAR_RELAYER_API_KEY: string
    }
  }
}

export {}
