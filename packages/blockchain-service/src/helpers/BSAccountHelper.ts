import { BSError } from '../error'

export type TBSAccountHelperPredicateParams = {
  address: string
  blockchain: string
}

export class BSAccountHelper {
  static predicate({ address, blockchain }: TBSAccountHelperPredicateParams) {
    return (account: TBSAccountHelperPredicateParams) =>
      address === account.address && blockchain === account.blockchain
  }

  static getKey(account: { key?: string; address: string }): string {
    if (!account.key) {
      throw new BSError(`Account ${account.address} has no key`, 'KEY_NOT_FOUND')
    }

    return account.key
  }

  static predicateNot({ address, blockchain }: TBSAccountHelperPredicateParams) {
    return (account: TBSAccountHelperPredicateParams) =>
      address !== account.address || blockchain !== account.blockchain
  }
}
