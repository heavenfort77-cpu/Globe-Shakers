# detail measure per globe tile (400 x 250 crops of the play camera): edge density and busy area inside the dome
import sys, numpy as np
from PIL import Image
im = np.asarray(Image.open(sys.argv[1]).convert('L'), np.float32)
names = ['village', 'workshop', 'ice', 'nye', 'lny', 'valentine', 'easter', 'halloween']
for i, n in enumerate(names):
    t = im[(i // 4) * 250:(i // 4) * 250 + 250, (i % 4) * 400:(i % 4) * 400 + 400][20:205, 70:330]
    gx = np.abs(np.diff(t, axis=1))[:-1, :]; gy = np.abs(np.diff(t, axis=0))[:, :-1]; g = np.hypot(gx, gy)
    edges = (g > 18).mean(); busy = (np.maximum.reduce([g[k:k + 8, j:j + 8].max() for k in range(0, g.shape[0] - 8, 8) for j in range(0, g.shape[1] - 8, 8)]) if False else None)
    blocks = np.array([[g[k:k + 10, j:j + 10].max() > 18 for j in range(0, g.shape[1] - 10, 10)] for k in range(0, g.shape[0] - 10, 10)])
    print(f'{n:10s} edge density {edges:.3f}  busy blocks {blocks.mean():.2f}')
