export class ChangePassword {
  password: string = '';
  password_confirmation: string = '';
  user_id: string | number = '';
  type: string = '';
}

export class ChangePasswordresponse {
  user_id!: string;
  message!: string;
}