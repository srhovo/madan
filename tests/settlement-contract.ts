// 编译期反例。错误类型若被放宽为 any，下列未使用的 @ts-expect-error 会使检查失败。
const checked = ProjectSettlementEngine.createProject({ quantityRaw: '2局', quantityMode: 'round', unitPrice: 20, serviceRaw: '样本' });
if (checked.ok) {
 const amount: number = ProjectSettlementEngine.aggregateProjects([checked.project]).totalPrice;
 // @ts-expect-error 已结算的小计不能接收展示文字
 checked.project.subtotal = '40元';
} else {
 // @ts-expect-error 失败分支没有可读取的小计
 checked.project.subtotal;
}
// @ts-expect-error 不接受未知结算单位
ProjectSettlementEngine.createProject({ quantityMode: 'weekly' });
// @ts-expect-error 草稿尚未结算，不能直接合计
ProjectSettlementEngine.aggregateProjects([{quantityRaw:'1'}]);
