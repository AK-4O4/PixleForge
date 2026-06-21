export function packEnginePayload(metadata: Record<string, any>, imageBuffer: ArrayBuffer): ArrayBuffer {

    const jsonString = JSON.stringify(metadata);

    const textEncoder = new TextEncoder();

    const metadataBytes = textEncoder.encode(jsonString);

    const metadataLength = metadataBytes.length;

    const totalByteLength = 4 + metadataLength + imageBuffer.byteLength;

    const packet = new ArrayBuffer(totalByteLength);

    const dataView = new DataView(packet);

    const uint8View = new Uint8Array(packet);

    dataView.setUint32(0, metadataLength, true);

    uint8View.set(metadataBytes, 4);

    const imageUint8 = new Uint8Array(imageBuffer);

    uint8View.set(imageUint8, 4 + metadataLength);

    return packet;

}