from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.serialization import pkcs12,Encoding, PublicFormat
from cryptography.hazmat.primitives import hashes
from cryptography import x509
from pathlib import Path
from hashlib import sha256
import struct,zipfile,sys
from io import BytesIO
home=Path(__file__).parent
certHash=(home/'fingerprint').read_text().split()[0]
def p32(n):return struct.pack('<I',n)
def p64(n):return struct.pack('<Q',n)
def lp(blob):return p32(len(blob))+blob
def digest(*sections):
    chunks=[]
    for sec in sections:
        for i in range(0,len(sec),1048576):
            d=sec[i:i+1048576]
            chunks.append(sha256(b'\xa5'+lp(d)).digest())
    return sha256(b'\x5a'+p32(len(chunks))+b''.join(chunks)).digest()
def split(b):
    i=b.rfind(b'PK\x05\x06')
    assert i>0 and i+22+int.from_bytes(b[i+20:i+22],'little')==len(b)
    cd=int.from_bytes(b[i+16:i+20],'little')
    assert b[cd:cd+4]==b'PK\x01\x02'
    return b[:cd],b[cd:i],b[i:]
def package(b):
    key,cert,_=pkcs12.load_key_and_certificates((home/'MangaShelf-release.p12').read_bytes(),(home/'MangaShelf-recovery.txt').read_bytes().strip())
    assert cert.fingerprint(hashes.SHA256()).hex()==certHash
    pre,cd,end=split(b)
    assert not pre.endswith(b'APK Sig Block 42')
    alg=p32(0x0103)
    data=lp(lp(alg+lp(digest(pre,cd,end))))+lp(lp(cert.public_bytes(Encoding.DER)))+lp(b'')
    sig=key.sign(data,padding.PKCS1v15(),hashes.SHA256())
    signer=lp(data)+lp(lp(alg+lp(sig)))+lp(cert.public_key().public_bytes(Encoding.DER,PublicFormat.SubjectPublicKeyInfo))
    value=p32(0x7109871a)+lp(lp(signer))
    pairs=p64(len(value))+value
    size=p64(len(pairs)+24)
    block=size+pairs+size+b'APK Sig Block 42'
    return pre+block+cd+end[:16]+p32(len(pre)+len(block))+end[20:]
def verify(b):
    assert zipfile.ZipFile(BytesIO(b)).testzip()==None
    pre,cd,end=split(b)
    assert pre.endswith(b'APK Sig Block 42')
    size=int.from_bytes(pre[-24:-16],'little')
    before=pre[:-(size+8)]
    block=BytesIO(pre[len(before):])
    def n(f,count=4):return int.from_bytes(f.read(count),'little')
    def read(f):return BytesIO(f.read(n(f)))
    assert n(block,8)==size and n(block,8)==size-32
    assert n(block)==0x7109871a
    signer=read(read(block))
    data=read(signer)
    dig=read(read(data))
    assert n(dig)==0x0103
    expected=read(dig).getvalue()
    cert=x509.load_der_x509_certificate(read(read(data)).getvalue())
    assert cert.fingerprint(hashes.SHA256()).hex()==certHash
    sig=read(read(signer))
    assert n(sig)==0x0103
    cert.public_key().verify(read(sig).getvalue(),data.getvalue(),padding.PKCS1v15(),hashes.SHA256())
    assert read(signer).getvalue()==cert.public_key().public_bytes(Encoding.DER,PublicFormat.SubjectPublicKeyInfo)
    assert expected==digest(before,cd,end[:16]+p32(len(before))+end[20:])
    print("APK v2 contents and certificate verified",certHash)
if __name__=='__main__':
    raw=Path(sys.argv[1]).read_bytes()
    signed=package(raw)
    verify(signed)
    Path(sys.argv[2]).write_bytes(signed)
    print('APK SHA-256',sha256(signed).hexdigest())
