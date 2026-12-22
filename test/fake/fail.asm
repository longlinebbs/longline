; A DOS door that is set up wrongly: it complains on its own screen, not on COM1, and stops.
org 100h
    mov ah, 9
    mov dx, msg
    int 21h
    mov ax, 4C01h
    int 21h
msg db 'FOSSIL driver not found. Run TEDIT to set up node 1.', 13, 10, '$'
