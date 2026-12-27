# 微信选择器接入

这里是供原安卓工程使用的 Capacitor 插件源码。网页 OTA 只包含 index.html。「下雪码单器」8.4.58 沿用原生 8.3.6 的插件配置，未注册此选择器插件，仍由系统处理普通的微信唤起。

## 在原工程中接入

1. 将 WechatChooserPlugin.java 放入 app/src/main/java/com/srhovo/madan。若原生项目使用其他包名，请同步修改包声明和导入。
2. 在 AndroidManifest.xml 的 manifest 下合并以下查询声明，以便在有包可见性限制的系统上判断微信能否处理此链接。无需查询全部应用。

```xml
<queries>
    <package android:name="com.tencent.mm" />
</queries>
```

3. 在继承 BridgeActivity 的 MainActivity 中，保留已有初始化和升级处理，在创建桥之前注册插件。以 Capacitor Android 7 为例。

```java
@Override
protected void onCreate(android.os.Bundle savedInstanceState) {
    registerPlugin(WechatChooserPlugin.class);
    super.onCreate(savedInstanceState);
}
```

4. 在原生项目执行测试和打包，使用原项目的签名流程。仅在与旧版本同签名、同应用 ID、版本码递增的构建上做覆盖升级验证。不要把密钥或签名配置提交到网页仓库。

## 行为与验收

插件只接收无参 choose 请求。目标固定为微信官方包的 weixin://，不传订单、剪贴板内容、账号或任意 URL。未安装、系统拒绝或启动失败时交给网页提示手动切换。系统接受请求只能证明已发起选择。取消、单微信直达、厂商隐藏分身都不能当作完成选择，也不能自动再唤起一次。

- 旧版壳和浏览器没有「每次选择」。选择偏好从支持的壳带回旧壳时，安全退回仅复制。微信内置浏览器不重复拉起。
- 分别在无微信、单微信、同包名分身和已设默认的双微信设备测试。检查主按钮、长按重选、取消选择、后台返回、重试和冷启动。记录系统版本和设备实际列出的选项。
- 核对粘贴文本、历史条数、老板使用统计和价格库。重开或重选微信不应改动这四项。不要给真实联系人发测试单。
- 自动化覆盖了网页对桥接能力和返回结果的处理。插件独立编译不能代替原工程构建、真机选择和签名升级验收。
