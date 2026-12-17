import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'Escriba un correo válido' })
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;
}
