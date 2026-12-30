export type RuleString = string;
export type RuleValue = RuleString | RuleString[];

export type RuleSet<T = Record<string, any>> = Partial<Record<keyof T & string, RuleValue>> &
  Record<string, RuleValue>;

export type ValidationErrors = Record<string, string[]>;
export type ErrorMap = ValidationErrors;

export interface ParsedRule {
  name: string;
  args: string[];
  rawArgString: string;
}

export interface AdapterContext<TValue = any, TData = Record<string, any>> {
  value: TValue;
  field: string;
  data: TData;
  arg: string;
  rule: ParsedRule;
}

export type AsyncAdapter<TValue = any, TData = Record<string, any>> = (
  ctx: AdapterContext<TValue, TData>,
) => boolean | Promise<boolean>;

export interface CustomRuleResult {
  valid: boolean;
  exclude?: boolean;
  meta?: Record<string, any>;
}

export interface CustomRuleContext<TValue = any, TData = Record<string, any>> {
  rule: ParsedRule;
  arg: string;
  field: string;
  pattern: string;
  fieldRules: string[];
  value: TValue;
  exists: boolean;
  data: TData;
  validator: FieldCraft<TData>;
  asyncMode: boolean;
  get: (path: string, defaultValue?: any) => any;
  has: (path: string) => boolean;
  attribute: (path: string) => string;
  addError: (path: string, message: string) => void;
  adapters: Record<string, any>;
}

export type CustomRule<TValue = any, TData = Record<string, any>> = (
  ctx: CustomRuleContext<TValue, TData>,
) => CustomRuleResult | Promise<CustomRuleResult>;

export interface AfterHookContext<TData = Record<string, any>> {
  validator: FieldCraft<TData>;
  data: TData;
  errors: MessageBag;
  validated: Partial<TData>;
  addError: (field: string, message: string) => void;
}

export type AfterHook<TData = Record<string, any>> = (
  ctx: AfterHookContext<TData>,
) => void | Promise<void>;

export interface ValidationResult<T = Record<string, any>> {
  valid: boolean;
  passes: boolean;
  fails: boolean;
  errors: ValidationErrors;
  validated: Partial<T>;
  safe: ValidatedInput<Partial<T>>;
}

export interface FieldCraftConfig<T = Record<string, any>> {
  data?: Partial<T> & Record<string, any>;
  rules?: RuleSet<T>;
  messages?: Record<string, string>;
  attributes?: Record<string, string>;
  values?: Record<string, Record<string, string>>;
  stopOnFirstFailure?: boolean;
  after?: AfterHook<T>[];
  adapters?: {
    unique?: AsyncAdapter<any, T>;
    exists?: AsyncAdapter<any, T>;
    current_password?: AsyncAdapter<any, T>;
    enum?: (value: any, args: string[]) => boolean | Promise<boolean>;
    [name: string]: AsyncAdapter<any, T> | ((value: any, args: string[]) => boolean | Promise<boolean>) | undefined;
  };
  extend?: Record<string, CustomRule<any, T>>;
}

export type MakeOptions<T = Record<string, any>> = FieldCraftConfig<T>;

export class MessageBag {
  constructor(errors?: ValidationErrors);
  first(field: string): string | null;
  get(field: string): string[];
  all(): string[];
  has(field: string): boolean;
  any(): boolean;
  allByField(): ValidationErrors;
}

export class ValidatedInput<T = Record<string, any>> {
  constructor(data?: T);
  only<K extends keyof T>(keys: K[]): ValidatedInput<Pick<T, K>>;
  only(keys: string[]): ValidatedInput<Record<string, any>>;
  except<K extends keyof T>(keys: K[]): ValidatedInput<Omit<T, K>>;
  except(keys: string[]): ValidatedInput<Record<string, any>>;
  all(): T;
  merge<U extends Record<string, any>>(extra: U): ValidatedInput<T & U>;
  collect(): T;
  toObject(): T;
  toJSON(): T;
}

export type SafeBuilder<T = Record<string, any>> = ValidatedInput<T>;

export class AuthorizationException extends Error {
  status: number;
  constructor(message?: string);
}

export class ValidationException extends Error {
  status: number;
  errorBag: string;
  errors: ValidationErrors;
  validator: FieldCraft<any>;
  constructor(validator: FieldCraft<any>, errorBag?: string);
  toJSON(): { message: string; errors: ValidationErrors };
}

export class FormRequest<TInput = Record<string, any>, TValidated = TInput> {
  stopOnFirstFailure: boolean;
  failOnUnknownFields: boolean;
  errorBag: string;
  context: Record<string, any>;
  constructor(data?: TInput, context?: Record<string, any>);
  authorize(): boolean | Promise<boolean>;
  prepareForValidation(): void | Promise<void>;
  rules(): RuleSet<TInput>;
  messages(): Record<string, string>;
  attributes(): Record<string, string>;
  values(): Record<string, Record<string, string>>;
  adapters(): NonNullable<FieldCraftConfig<TInput>["adapters"]>;
  extend(): Record<string, CustomRule<any, TInput>>;
  after(): AfterHook<TInput>[];
  passedValidation(): void | Promise<void>;
  input(key: string, defaultValue?: any): any;
  all(): TInput;
  merge(partial?: Partial<TInput> & Record<string, any>): this;
  replace(newData?: TInput): this;
  validate(): TValidated;
  validateAsync(): Promise<TValidated>;
  validated(): TValidated;
  safe(): ValidatedInput<TValidated>;
  errors(): MessageBag;
}

export class FieldCraft<T = Record<string, any>> {
  constructor(config?: FieldCraftConfig<T>);
  static make<T = Record<string, any>>(config?: FieldCraftConfig<T>): FieldCraft<T>;
  static MessageBag: typeof MessageBag;
  static ValidatedInput: typeof ValidatedInput;
  static FormRequest: typeof FormRequest;
  static AuthorizationException: typeof AuthorizationException;
  static ValidationException: typeof ValidationException;
  extend(name: string, fn: CustomRule<any, T>): this;
  after(callback: AfterHook<T>): this;
  setData(data: Partial<T> & Record<string, any>): this;
  setRules(rules: RuleSet<T>): this;
  setMessages(messages: Record<string, string>): this;
  setAttributes(attributes: Record<string, string>): this;
  setValues(values: Record<string, Record<string, string>>): this;
  stopOnFirstFailure(): this;
  addError(field: string, message: string): this;
  errors(): MessageBag;
  validated(): Partial<T>;
  safe(): ValidatedInput<Partial<T>>;
  passes(): boolean;
  fails(): boolean;
  passesAsync(): Promise<boolean>;
  failsAsync(): Promise<boolean>;
  validateSync(): ValidationResult<T>;
  validateAsync(): Promise<ValidationResult<T>>;
}

export type Validator<T = Record<string, any>> = FieldCraft<T>;

export function make<T = Record<string, any>>(config?: FieldCraftConfig<T>): FieldCraft<T>;

export default FieldCraft;
