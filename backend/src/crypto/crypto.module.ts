import { Global, Module } from '@nestjs/common';
import { ICipher } from './i.cipher.js';
import { IPasswordHasher } from './i.password-hasher.js';
import { ITokenHasher } from './i.token-hasher.js';
import { AesGcmCipher } from './implementations/aes-gcm.cipher.js';
import { BcryptPepperPasswordHasher } from './implementations/bcrypt-pepper.password-hasher.js';
import { Sha256TokenHasher } from './implementations/sha256.token-hasher.js';

@Global()
@Module({
  providers: [
    { provide: IPasswordHasher, useClass: BcryptPepperPasswordHasher },
    { provide: ITokenHasher, useClass: Sha256TokenHasher },
    { provide: ICipher, useClass: AesGcmCipher },
  ],
  exports: [IPasswordHasher, ITokenHasher, ICipher],
})
export class CryptoModule {}
