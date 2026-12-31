import pathlib,hashlib,torch,torchvision
from torch import nn
p=pathlib.Path('vb-split-research/resnet18.pth')
assert hashlib.file_digest(p.open('rb'),'sha256').hexdigest()=='f37072fd47e89c5e827621c5baffa7500819f7896bbacec160b1a16c560e07ec'
torch.set_num_threads(2)
m=torchvision.models.resnet18(weights=None)
m.load_state_dict(torch.load(p,weights_only=True,map_location='cpu'))
enc=nn.Sequential(*list(m.children())[:-2]).eval()
x=torch.zeros((1,3,224,224),dtype=torch.float32)
with torch.no_grad(): y=enc(x)
assert tuple(y.shape)==(1,512,7,7)
torch.onnx.export(enc,x,'vb-split-research/resnet18-features.onnx',input_names=['pixel_values'],output_names=['patches'],opset_version=17,dynamo=False)
print('exported features',tuple(y.shape),flush=True)
