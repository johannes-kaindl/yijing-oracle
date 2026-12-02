// Plugin-Hülle: der ganze Code liegt in der App `yijing-oracle` von obsidian-kit (vendort nach `src/vendor/kit-app/yijing-oracle/`, `tools/kit-sync`).
import { Plugin } from "obsidian";
import { mountYijingOracle } from "./vendor/kit-app/yijing-oracle";

export default class YijingOraclePlugin extends Plugin {
  async onload(): Promise<void> {
    await mountYijingOracle(this);
  }
}
