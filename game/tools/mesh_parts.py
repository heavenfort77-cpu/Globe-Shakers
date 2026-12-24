# lists the separate pieces of a globe's packed scene (assets/interiors.json): box in mm (x, y above the floor base, z) and size.
# For set-pieces: find the approved prop that will move or act. Read only.
# Usage (from game/): python3 -I tools/mesh_parts.py <globe> [x0,x1,z0,z1 in mm] [least vertices]
import os,sys,json,base64,gzip,numpy as np
from collections import defaultdict
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','interiors.json')
j=json.load(open(P)); import gzip
raw=bytearray(gzip.decompress(base64.b64decode(j['buffers'][0]['uri'].split(',',1)[1])))
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def acc(i):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; dt=np.dtype(CT[a['componentType']]); n=NC[a['type']]; off=bv.get('byteOffset',0)+a.get('byteOffset',0); st=bv.get('byteStride',dt.itemsize*n)
    return np.ndarray((a['count'],n),dt,buffer=raw,offset=off,strides=(st,dt.itemsize)),a
def comps(node):
    m=j['meshes'][node['mesh']]; out=[]
    for p in m['primitives']:
        q,a=acc(p['attributes']['POSITION']); idx,_=acc(p['indices']); idx=idx.reshape(-1); d=32767. if a['componentType']==5122 else 1.
        w=q[:,:3].astype(float)/d*np.array(node['scale'])+np.array(node['translation'])
        key={}; rep=np.zeros(len(w),int)
        for i,k in enumerate(map(tuple,np.round(w*20000).astype(int))): rep[i]=key.setdefault(k,i)
        par=list(range(len(w)))
        def f(x):
            while par[x]!=x: par[x]=par[par[x]]; x=par[x]
            return x
        for t in rep[idx].reshape(-1,3):
            a0=f(t[0])
            for k in t[1:]: par[f(k)]=a0
        g=defaultdict(list)
        for i in range(len(w)): g[f(rep[i])].append(i)
        out.append((p,q,w,idx,[np.array(v) for v in g.values()]))
    return out
if __name__=='__main__':
    gid=sys.argv[1]; box=[float(v) for v in sys.argv[2].split(',')] if len(sys.argv)>2 else [-999,999,-999,999]; least=int(sys.argv[3]) if len(sys.argv)>3 else 1
    for nd in j['nodes']:
        if not nd['name'].startswith(gid+'__'): continue
        for p,q,w,idx,g in comps(nd):
            print(nd['name'],len(w),'vertices',len(idx)//3,'triangles')
            for v in sorted(g,key=lambda v:-len(v)):
                lo,hi=w[v].min(0)*1000,w[v].max(0)*1000; lo[1]-=140; hi[1]-=140
                if len(v)>=least and lo[0]>=box[0] and hi[0]<=box[1] and lo[2]>=box[2] and hi[2]<=box[3]: print('  ',np.round(lo,1),np.round(hi,1),len(v))
