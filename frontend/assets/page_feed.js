window.DrumPages = window.DrumPages || {};

function emptyFeed() {
  return {
    channel: "CAN_A",
    arbitration_hex: "1A0",
    extended: false,
    brs: 1,
    brs_data: "",
    esi: 0,
    dlc: 8,
    payload_hex: "",
    remote: false,
    sequence: 13,
    ecu_name: "INV-A",
    nominal_bitrate: "",
    data_bitrate: "",
    crc_hex: "",
    raw_dyn_bits: "",
    sample_id: "",
    fd: true,
  };
}

window.DrumPages.FeedPage = {
  props: ["token", "active"],
  data: function () {
    return {
      form: emptyFeed(),
      channels: [],
      ecus: [],
      filters: [],
      ladder: [],
      samples: [],
      sampleId: "",
      waveBits: "",
      waveView: null,
      waveReplayInfo: null,
      waveBusy: false,
      waveMsg: "",
      banner: "",
      bad: false,
      busy: false,
    };
  },
  computed: {
    channelEcus: function () {
      return this.ecus.filter((item) => item.channel === this.form.channel);
    },
    channelFilters: function () {
      return this.filters.filter((item) => item.channel === this.form.channel);
    },
    declared: function () {
      const row = this.ladder.find((item) => item.dlc === Number(this.form.dlc));
      return row ? row.payload_len : null;
    },
    actualBytes: function () {
      const hex = String(this.form.payload_hex || "").replace(/\s+/g, "");
      if (!hex) return 0;
      if (hex.length % 2) return null;
      return hex.length / 2;
    },
    waveReasons: function () {
      return (this.waveView && this.waveView.reasons) || [];
    },
    waveChunks: function () {
      const bits = this.waveView && this.waveView.decoded && this.waveView.decoded.payload_bits;
      if (!bits) return [];
      const out = [];
      for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8));
      return out;
    },
  },
  watch: {
    active: function (value) {
      if (value) this.reload();
    },
  },
  mounted: function () {
    this.reload();
  },
  methods: {
    async reload() {
      const channels = await window.DrumApi("/api/registry/channels", {}, this.token);
      const ecus = await window.DrumApi("/api/registry/ecus", {}, this.token);
      const filters = await window.DrumApi("/api/registry/filters", {}, this.token);
      const ladder = await window.DrumApi("/api/registry/dlc-ladder", {}, this.token);
      const samples = await window.DrumApi("/api/waveform/samples", {}, this.token);
      this.channels = (channels.data && channels.data.channels) || [];
      this.ecus = (ecus.data && ecus.data.ecus) || [];
      this.filters = (filters.data && filters.data.filters) || [];
      this.ladder = (ladder.data && ladder.data.rows) || [];
      this.samples = (samples.data && samples.data.samples) || [];
      if (!this.channels.some((item) => item.name === this.form.channel) && this.channels[0]) {
        this.form.channel = this.channels[0].name;
      }
    },
    body() {
      const form = this.form;
      const payload = {
        channel: form.channel,
        arbitration_hex: form.arbitration_hex,
        extended: !!form.extended,
        brs: Number(form.brs),
        esi: Number(form.esi),
        dlc: Number(form.dlc),
        payload_hex: form.payload_hex,
        remote: !!form.remote,
        sequence: Number(form.sequence),
        ecu_name: form.ecu_name,
        fd: true,
      };
      if (form.brs_data !== "" && form.brs_data !== null) payload.brs_data = Number(form.brs_data);
      if (form.nominal_bitrate !== "") payload.nominal_bitrate = Number(form.nominal_bitrate);
      if (form.data_bitrate !== "") payload.data_bitrate = Number(form.data_bitrate);
      if (form.crc_hex) payload.crc_hex = form.crc_hex;
      if (form.raw_dyn_bits) payload.raw_dyn_bits = form.raw_dyn_bits;
      if (form.sample_id) payload.sample_id = form.sample_id;
      return payload;
    },
    reasonText(item) {
      return item.detail ? item.text + "：" + item.detail : item.text;
    },
    async submit() {
      this.busy = true;
      const result = await window.DrumApi("/api/feed", {
        method: "POST",
        body: JSON.stringify(this.body()),
      }, this.token);
      this.busy = false;
      const data = result.data || {};
      this.bad = data.disposition === "scrap" || result.status !== 200;
      if (result.status !== 200) {
        this.banner = data.message || "投喂被拒绝";
        return;
      }
      if (data.disposition === "folio") {
        this.banner = "已写入正式录包册，册页 " + data.folio_id;
        this.form.sequence = Number(this.form.sequence) + 1;
      } else if (data.disposition === "retry") {
        this.banner = "重传只增加了次数，原册页 " + data.folio_id + " 的载荷没有被盖住";
      } else {
        const reasons = (data.report && data.report.reasons) || [];
        this.banner = "当场判废，进入废帧匣 #" + data.scrap_id + "（拒收审计 #" + data.reject_audit_id + "）："
          + reasons.map((item) => this.reasonText(item)).join("；");
        if (window.DrumShell) window.DrumShell.refreshHealth();
      }
    },
    toPreview() {
      sessionStorage.setItem("drumcan_draft", JSON.stringify(this.body()));
      if (window.DrumNav) window.DrumNav.go("preview");
    },
    useEcu(ecu) {
      this.form.ecu_name = ecu.ecu_name;
      this.form.arbitration_hex = ecu.arbitration_hex;
      this.form.extended = !!ecu.extended;
      this.form.channel = ecu.channel;
    },
    loadSample(sample) {
      const f = sample.frame || {};
      this.form.channel = f.channel || this.form.channel;
      this.form.arbitration_hex = f.arbitration_hex || "";
      this.form.extended = !!f.extended;
      this.form.brs = f.brs != null ? f.brs : 1;
      this.form.brs_data = f.brs_data != null ? f.brs_data : "";
      this.form.esi = f.esi != null ? f.esi : 0;
      this.form.dlc = f.dlc != null ? f.dlc : 8;
      this.form.payload_hex = f.payload_hex || "";
      this.form.remote = !!f.remote;
      this.form.sequence = f.sequence != null ? f.sequence : this.form.sequence;
      this.form.ecu_name = f.ecu_name || "";
      this.form.nominal_bitrate = f.nominal_bitrate != null ? f.nominal_bitrate : "";
      this.form.data_bitrate = f.data_bitrate != null ? f.data_bitrate : "";
      this.form.crc_hex = f.crc_hex || "";
      this.form.raw_dyn_bits = f.raw_dyn_bits || "";
      this.form.sample_id = sample.sample_id;
      this.sampleId = sample.sample_id;
      this.waveBits = f.raw_dyn_bits || "";
      this.waveView = null;
      this.waveReplayInfo = null;
      this.waveMsg = "";
      this.banner = "已载入台架样本 " + sample.sample_id + "：" + (sample.title || "");
      this.bad = !!(sample.expect && sample.expect.verdict === "rejected");
    },
    onWaveInput() {
      this.form.raw_dyn_bits = this.waveBits;
      this.form.sample_id = this.sampleId || this.form.sample_id;
      this.waveView = null;
    },
    waveBody() {
      const base = this.body();
      base.sample_id = this.sampleId || this.form.sample_id || null;
      base.bits = this.waveBits;
      return base;
    },
    async waveDecode() {
      this.waveBusy = true;
      this.waveMsg = "";
      const result = await window.DrumApi("/api/waveform/decode", {
        method: "POST",
        body: JSON.stringify(this.waveBody()),
      }, this.token);
      this.waveBusy = false;
      if (result.status !== 200) {
        this.waveView = null;
        this.waveMsg = (result.data && result.data.message) || "波形解码失败";
        return;
      }
      this.waveView = result.data;
    },
    async waveReplay() {
      this.waveBusy = true;
      this.waveMsg = "";
      const result = await window.DrumApi("/api/waveform/replay", {
        method: "POST",
        body: JSON.stringify(this.waveBody()),
      }, this.token);
      this.waveBusy = false;
      const data = result.data || {};
      if (result.status !== 200) {
        this.waveMsg = data.message || "波形回放失败";
        return;
      }
      if (data.disposition === "scrap") {
        this.waveView = {
          verdict: "rejected",
          sample_id: (data.waveform && data.waveform.sample_id) || this.sampleId,
          reasons: (data.report && data.report.reasons) || [],
          findings: (data.report && data.report.stuff_findings) || [],
          message: "回放支路已按口径甲当场判废并登记拒收。",
        };
        this.waveReplayInfo = { scrap_id: data.scrap_id, audit_id: data.reject_audit_id };
        if (window.DrumShell) window.DrumShell.refreshHealth();
      } else if (data.verdict === "decoded") {
        this.waveView = data;
      }
    },
  },
  template: `
    <section class="sheet">
      <form class="form" @submit.prevent="submit">
        <h2>CAN 帧投喂</h2>
        <label>通道
          <select v-model="form.channel">
            <option v-for="item in channels" :key="item.name" :value="item.name">{{ item.name }} · {{ item.note }}</option>
          </select>
        </label>
        <label>仲裁标识 <input v-model="form.arbitration_hex" class="mono" /></label>
        <label>扩展帧 <input type="checkbox" v-model="form.extended" /></label>
        <label>长度码
          <select v-model.number="form.dlc">
            <option v-for="row in ladder" :key="row.dlc" :value="row.dlc">{{ row.dlc }} → {{ row.payload_len }} 字节</option>
          </select>
        </label>
        <label>载荷 <textarea v-model="form.payload_hex" class="mono" placeholder="偶数字节的十六进制"></textarea></label>
        <label>速率切换 <select v-model.number="form.brs"><option :value="1">1 数据段升速</option><option :value="0">0 全程标称</option></select></label>
        <label>数据场切换 <input v-model="form.brs_data" placeholder="留空则与控制场相同" /></label>
        <label>错误指示 <select v-model.number="form.esi"><option :value="0">0 错误主动</option><option :value="1">1 错误被动</option></select></label>
        <label>远程请求 <input type="checkbox" v-model="form.remote" /></label>
        <label>总线序号 <input v-model.number="form.sequence" type="number" min="0" max="65535" /></label>
        <label>电控名称 <input v-model="form.ecu_name" /></label>
        <label>校核 <input v-model="form.crc_hex" class="mono" placeholder="留空则由录包计算" /></label>
        <label>样本编号 <input v-model="form.sample_id" class="mono" placeholder="如 DC-STF-05（可留空）" /></label>
        <label>动态波形比特 <textarea v-model="form.raw_dyn_bits" class="mono" rows="3" placeholder="可选：台架采到的已填充动态位流；填写后强制过位填充规程闸门" @input="waveBits = form.raw_dyn_bits"></textarea></label>
        <p class="banner" :class="{ bad: actualBytes !== null && declared !== null && actualBytes !== declared }">
          长度码声明 {{ declared === null ? "无效" : declared + " 字节" }}，当前载荷 {{ actualBytes === null ? "还不是偶数字节" : actualBytes + " 字节" }}。
        </p>
        <div class="row-actions">
          <button class="solid" type="submit" :disabled="busy">写入判定</button>
          <button class="line" type="button" @click="toPreview">先看解码</button>
        </div>
        <p v-if="banner" class="banner" :class="{ bad: bad }">{{ banner }}</p>
      </form>
      <aside class="side">
        <h2>本通道登记</h2>
        <article v-for="ecu in channelEcus" :key="ecu.id" class="ecu">
          <button class="line" type="button" @click="useEcu(ecu)">{{ ecu.ecu_name }}</button>
          <span class="mono">{{ ecu.arbitration_hex }}</span>
          <span class="tag" :class="{ off: ecu.node_class !== 'active' }">{{ ecu.node_label }}</span>
        </article>
        <h2>过滤</h2>
        <article v-for="item in channelFilters" :key="item.id" class="ecu">
          <span>{{ item.label }}</span>
          <span class="mono">{{ item.id_hex }} / {{ item.mask_hex }}</span>
        </article>
      </aside>
      <div class="wave-panel">
        <div class="wave-head">
          <h2>台架波形采样面 · 位填充规程闸门</h2>
          <span class="wave-rule">连续五个相同位后必须是反相填充位，违者当场判废</span>
        </div>
        <div class="sample-chips">
          <button v-for="s in samples" :key="s.sample_id" type="button"
                  class="sample-chip" :class="{ on: sampleId === s.sample_id, bad: s.expect && s.expect.verdict === 'rejected' }"
                  @click="loadSample(s)">{{ s.sample_id }}<small>{{ s.violation ? '坏样本' : '合规对照' }}</small></button>
        </div>
        <p class="wave-desc" v-if="samples && sampleId">{{ (samples.find(s => s.sample_id === sampleId) || {}).description }}</p>
        <label class="wave-label">波形比特序列（0/1，可含空白）
          <textarea v-model="waveBits" class="mono wave-bits" rows="4" spellcheck="false"
                    placeholder="粘贴台架采集的动态区波形；或点上方 DC-STF-05 一键载入"></textarea>
        </label>
        <div class="row-actions">
          <button class="solid" type="button" :disabled="waveBusy || !waveBits" @click="waveDecode">严格判废解码（不落库）</button>
          <button class="line danger" type="button" :disabled="waveBusy || !waveBits" @click="waveReplay">离线回放并登记拒收</button>
          <span class="banner bad" v-if="waveMsg" style="margin:0">{{ waveMsg }}</span>
        </div>
        <div v-if="waveView" class="verdict" :class="waveView.verdict">
          <template v-if="waveView.verdict === 'rejected'">
            <h3>⛔ 当场判废 · 禁止进入正式录包册</h3>
            <p class="verdict-msg">{{ waveView.message || '波形违背位填充规程' }}</p>
            <ul class="findings">
              <li v-for="(item, i) in waveReasons" :key="i" class="mono">
                <strong>[{{ item.code }}]</strong> {{ reasonText(item) }}
              </li>
            </ul>
            <p v-if="waveReplayInfo" class="mono">已留痕：废帧匣 #{{ waveReplayInfo.scrap_id }} · 拒收审计 #{{ waveReplayInfo.audit_id }}（正式台账零增）</p>
          </template>
          <template v-else>
            <h3>✅ 规程通过 · 已严格去填充并还原</h3>
            <p class="verdict-msg">{{ waveView.message }}</p>
            <p class="mono">未填充 {{ waveView.unstuffed_len }} 位 · 填充位 {{ waveView.stuff_count }} 个
              · 标识 {{ waveView.decoded && waveView.decoded.arbitration_hex }} · DLC {{ waveView.decoded && waveView.decoded.dlc_code }}
              · 载荷 {{ waveView.decoded && waveView.decoded.payload_hex }}</p>
            <div class="bytes">
              <div v-for="(b,i) in waveChunks" :key="i" class="byte">{{ b }}</div>
            </div>
          </template>
        </div>
      </div>
    </section>
  `,
};
