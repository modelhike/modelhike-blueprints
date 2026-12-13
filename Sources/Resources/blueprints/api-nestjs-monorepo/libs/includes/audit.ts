export interface AuditRef {
  ref?: string;
  type?: string;
  display?: string;
}

export class Audit {
  ver: string;
  crBy: AuditRef;
  crDt: Date;
  upDt: Date;
  upBy: AuditRef;
  srcId: string;
  srcApp: string;
  del: boolean;
}
