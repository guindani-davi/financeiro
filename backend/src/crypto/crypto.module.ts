import { Global, Module } from '@nestjs/common';
import { IPasswordHasher } from './i.password-hasher.js';
import { ITokenHasher } from './i.token-hasher.js';
import { BcryptPepperPasswordHasher } from './implementations/bcrypt-pepper.password-hasher.js';
import { Sha256TokenHasher } from './implementations/sha256.token-hasher.js';

@Global()
@Module({
  providers: [
    { provide: IPasswordHasher, useClass: BcryptPepperPasswordHasher },
    { provide: ITokenHasher, useClass: Sha256TokenHasher },
  ],
  exports: [IPasswordHasher, ITokenHasher],
})
export class CryptoModule {}
