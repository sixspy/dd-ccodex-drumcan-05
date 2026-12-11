"""请求体。投喂和预览共用同一份字段。"""

from __future__ import annotations

from pydantic import BaseModel, Field


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=64)


class FeedIn(BaseModel):
    channel: str
    arbitration_hex: str
    extended: bool = False
    brs: int = 1
    brs_data: int | None = None
    esi: int = 0
    dlc: int
    payload_hex: str = ""
    remote: bool = False
    sequence: int
    nominal_bitrate: int | None = None
    data_bitrate: int | None = None
    ecu_name: str = ""
    crc_hex: str | None = None
    raw_dyn_bits: str | None = None
    sample_id: str | None = Field(default=None, max_length=64)
    fd: bool = True


class WaveformIn(BaseModel):
    """台架波形采样/离线回放请求。

    波形比特可用 bits / raw_dyn_bits / waveform_bits / waveform / raw_bits
    任一名字给出；同时可携带一帧的结构化上下文，便于走完整判定。
    """

    sample_id: str | None = Field(default=None, max_length=64)
    bits: str | None = None
    raw_dyn_bits: str | None = None
    waveform_bits: str | None = None
    waveform: str | None = None
    raw_bits: str | None = None
    channel: str | None = None
    arbitration_hex: str | None = None
    extended: bool = False
    brs: int | None = None
    brs_data: int | None = None
    esi: int | None = None
    dlc: int | None = None
    payload_hex: str | None = None
    remote: bool = False
    sequence: int | None = None
    ecu_name: str | None = None
    nominal_bitrate: int | None = None
    data_bitrate: int | None = None
    crc_hex: str | None = None
    fd: bool = True
