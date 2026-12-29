export interface ValidationResult {
  passes: boolean;
  fails: boolean;
  errors: Record<string, string[]>;
  validated: Record<string, any>;
  safe: ValidatedInput;
}

export interface FieldCraftConfig {
  data?: Record<string, any>;
  rules?: Record<string, string | string[]>;
  messages?: Record<string, string>;
  attributes?: Record<string, string>;
  values?: Record<string, Record<string, string>>;
  stopOnFirstFailure?: boolean;
  after?: Array<(ctx: {
    validator: FieldCraft;
    data: Record<string, any>;
    errors: MessageBag;
    validated: Record<string, any>;
    addError: (field: string, message: string) => void;
  }) => void | Promise<void>>;
  adapters?: {
    unique?: (ctx: any) => boolean | Promise<boolean>;
    exists?: (ctx: any) => boolean | Promise<boolean>;
    current_password?: (value: any) => boolean | Promise<boolean>;
    enum?: (value: any, args: string[]) => boolean | Promise<boolean>;
  };
  extend?: Record<string, (ctx: any) => { valid: boolean; exclude?: boolean; meta?: Record<string, any> } | Promise<any>>;
}

export class MessageBag {
  constructor(errors?: Record<string, string[]>);
  first(field: string): string | null;
  get(field: string): string[];
  all(): string[];
  has(field: string): boolean;
  any(): boolean;
  allByField(): Record<string, string[]>;
}

export class ValidatedInput {
  constructor(data?: Record<string, any>);
  only(keys: string[]): Record<string, any>;
  except(keys: string[]): Record<string, any>;
  all(): Record<string, any>;
  merge(extra: Record<string, any>): ValidatedInput;
  collect(): Record<string, any>;
}

export class AuthorizationException extends Error {
  status: number;
  constructor(message?: string);
}

export class ValidationException extends Error {
  status: number;
  errorBag: string;
  errors: Record<string, string[]>;
  validator: FieldCraft;
  constructor(validator: FieldCraft, errorBag?: string);
  toJSON(): { message: string; errors: Record<string, string[]> };
}

export class FormRequest {
  stopOnFirstFailure: boolean;
  failOnUnknownFields: boolean;
  errorBag: string;
  context: Record<string, any>;
  constructor(data?: Record<string, any>, context?: Record<string, any>);
  authorize(): boolean | Promise<boolean>;
  prepareForValidation(): void | Promise<void>;
  rules(): Record<string, string | string[]>;
  messages(): Record<string, string>;
  attributes(): Record<string, string>;
  values(): Record<string, Record<string, string>>;
  adapters(): NonNullable<FieldCraftConfig["adapters"]>;
  after(): NonNullable<FieldCraftConfig["after"]>;
  passedValidation(): void | Promise<void>;
  input(key: string, defaultValue?: any): any;
  all(): Record<string, any>;
  merge(partial?: Record<string, any>): this;
  replace(newData?: Record<string, any>): this;
  validate(): Record<string, any>;
  validateAsync(): Promise<Record<string, any>>;
  validated(): Record<string, any>;
  safe(): ValidatedInput;
  errors(): MessageBag;
}

export class FieldCraft {
  constructor(config?: FieldCraftConfig);
  static make(config?: FieldCraftConfig): FieldCraft;
  static MessageBag: typeof MessageBag;
  static ValidatedInput: typeof ValidatedInput;
  static FormRequest: typeof FormRequest;
  static AuthorizationException: typeof AuthorizationException;
  static ValidationException: typeof ValidationException;
  extend(name: string, fn: any): this;
  after(callback: any): this;
  setData(data: Record<string, any>): this;
  setRules(rules: Record<string, string | string[]>): this;
  setMessages(messages: Record<string, string>): this;
  setAttributes(attributes: Record<string, string>): this;
  setValues(values: Record<string, Record<string, string>>): this;
  stopOnFirstFailure(): this;
  addError(field: string, message: string): this;
  errors(): MessageBag;
  validated(): Record<string, any>;
  safe(): ValidatedInput;
  passes(): boolean;
  fails(): boolean;
  passesAsync(): Promise<boolean>;
  failsAsync(): Promise<boolean>;
  validateSync(): ValidationResult;
  validateAsync(): Promise<ValidationResult>;
}

export default FieldCraft;
