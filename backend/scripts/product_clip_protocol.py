"""Fixed subprocess protocol and vector space for paired product embeddings."""

PAIR_OPERATION = "embed-pair-v1"
PAIR_PROFILE = "laion-vit-b32-paired-v1"
QUALIFICATION_OPTION = "--qualify-cuda-v5"
QUALIFICATION_RUNTIME = "torch-2.13.0-cu126-transformers-5.10.1"
CPU_OPTION = "--cpu-v5"
CPU_RUNTIME = "torch-2.13.0-cpu-transformers-5.10.1"
CPU_PROVIDER = "local-openclip-cpu-v5"
DIMENSION = 512
TEXT_LIMIT = 512
PAIR_RESPONSE_LIMIT = 32 * 1024
