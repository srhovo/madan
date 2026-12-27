// 仅描述结算引擎读取的外部接口。运行时由 index.html 中原有定义提供。
declare const ORDER_PROJECT_SCHEMA_VERSION: number;
declare function appLogSilent(error: unknown): void;
declare class PriceRuleEngine {
 static normalizeServiceDisplay(raw: unknown): string;
 static normalizePositivePrice(raw: unknown): number | null;
}

type BillingMode = 'round' | 'hour';
type SurchargeInput = { ruleId?: string; name?: string; target?: string; keyword?: string; unitPrice?: string | number };
type ProjectInput = {
 id?: string; quantityMode?: BillingMode; quantityRaw?: string | number;
 serviceRaw?: string; serviceDisplay?: string; matchedRuleId?: string; matchedRuleLabel?: string;
 matchedVariant?: string; matchedAlias?: string; baseUnitPrice?: number | string; unitPrice?: number | string;
 surcharges?: SurchargeInput[]; priceSource?: string; createdAt?: number; libraryId?: string;
 entrySource?: string; sourceExpression?: string;
};
type DurationProfile = { hours: number; minutes: number; rounds: number; hasExplicitMinutes: boolean };
type ParsedQuantity = {
 ok: boolean; raw: string; normalized: string; mode: BillingMode; error: string;
 billingQuantity: number; calculationQuantity: number; durationMinutes: number;
 components: { hours: number; minutes: number; rounds: number };
};
type PricedProject = ProjectInput & {
 schemaVersion: number; id: string; quantityRaw: string; quantityMode: BillingMode; serviceDisplay: string;
 billingQuantity: number; durationMinutes: number; subtotal: number;
 unitPrice: number; baseUnitPrice: number; effectiveUnitPrice: number; surchargeUnitPrice: number;
 surcharges: Array<Required<SurchargeInput> & {settleType: BillingMode; unitPrice: number}>;
};
type ProjectResult = { ok: false; error: string; project: null } | { ok: true; error: string; project: PricedProject };
type Settlement = {
 projects: PricedProject[]; totalPrice: number; totalDurationMinutes: number;
 durationText: string; exactDurationText: string; durationEstimated: boolean; typeText: string;
};
