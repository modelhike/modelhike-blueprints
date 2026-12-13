//import * as bcrypt from 'bcrypt';
import { AuditRef } from 'libs/includes/audit';

export interface UserExtendedRef extends AuditRef {
  info?: any;
  infoType?: string;
  avatar?: string;
  linkRef?: string;
  linkType?: string;
}

export class UserSessionJwt {
  userRef?: string;
  userDisp?: string;
  loginId?: string;
  userAvatar?: string;
  role?: string;
  type?: string;

  constructor(payload: any) {
    // (this.userRef = payload.userRef),
    //   (this.userDisp = payload.userDisp),
    //   (this.loginId = payload.loginId),
    //   (this.role = payload.role),
    //   (this.userAvatar = payload.userAvatar),
    //   (this.type = payload.type);
  }

  public getUserRef(): AuditRef {
    const obj: AuditRef = {};
    obj.ref = this.userRef;
    obj.display = this.userDisp;
    return obj;
  }

  public getUserExtendedRef(): UserExtendedRef {
    const obj: UserExtendedRef = {};
    obj.ref = this.userRef;
    obj.display = this.userDisp;
    obj.avatar = this.userAvatar;
    return obj;
  }

  public isGuestToken(): boolean {
    return this.type === 'guest';
  }
}

