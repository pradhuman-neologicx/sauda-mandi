export class ChangePassword {
  password: any;
  password_confirmation: any;
  user_id: any;
  type: any;

}

export class ChangePasswordresponse {
  user_id!: string;
  message!: string;
}